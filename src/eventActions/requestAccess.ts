// Where a schema may send requests, and with what. A chunk of its own (see
// vite.config.ts) that must not import anything: validateSchema uses it as
// well, and whatever both need would end up in the code of every form.

/** `{{name}}`, with the name in between. */
export const PLACEHOLDER = /\{\{([^{}]*)\}\}/g;

export const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];

/**
 * An allowlist: `Cookie`, `Host` and tokens are the app's business, and headers
 * such as `X-Original-URL` or `X-HTTP-Method-Override` would make some servers
 * do something else than what was checked. The app adds any other header in
 * `onRequest`. A body is always JSON, and saying so makes the browser ask
 * another site for permission first.
 */
export const problemWithHeader = (
  name: string,
  value: unknown
): string | undefined => {
  const lower = name.toLowerCase();
  if (!["accept", "accept-language", "content-type"].includes(lower))
    return "A schema can only set Accept, Accept-Language and Content-Type. Add others in onRequest.";
  if (typeof value !== "string" || !/^[ -~]*$/.test(value))
    return "It has to be plain text.";
  if (value.includes("{{")) return "Placeholders are not filled in here.";
  if (
    lower === "content-type" &&
    !/^application\/([\w.-]+\+)?json *(;|$)/i.test(value)
  )
    return "A body is always sent as JSON.";
};

export type Access = {
  allowedOrigins?: string[];
  allowedEndpoints?: string[];
};

/** The page that an address is relative to. */
export type Page = { base: string; origin: string };

/**
 * The text without any encoding, however often it was encoded: servers differ
 * in how often they decode. Undefined if that is not clear.
 */
const decoded = (text: string): string | undefined => {
  for (let i = 0; i < 5; i++) {
    // Never valid in UTF-8, but once a way to write "." and "/".
    if (/%(c[01]|e0%[89]|f0%8|f[89a-f])/i.test(text)) return undefined;
    const next = text.replace(/%(?:u00)?([\da-f]{2})/gi, (_, hex) =>
      String.fromCharCode(parseInt(hex, 16))
    );
    if (next === text) return text;
    text = next;
  }
};

const problemWithPath = (path: string): string | undefined => {
  const text = decoded(path);
  // Browsers drop some of them, so ".\t." would become "..".
  if (text === undefined || /[^ -~\u0080-\uffff]/.test(text))
    return "its path holds characters that don't belong there";
  // Some servers ignore what follows these marks, or spaces at the end.
  if (/(^|[\\/])\.\.? *($|[\\/;?#])/.test(text))
    return 'its path holds "." or ".." as a part';
};

type Checked = { url: URL; problem?: undefined } | { problem: string };

/**
 * Fills in an address and checks where it really leads, once the browser has
 * read it. A value fills one part of the address and can change neither the
 * site nor the folder.
 */
export const checkAddress = (
  address: string,
  valueOf: (name: string) => string,
  { allowedOrigins, allowedEndpoints }: Access,
  { base, origin }: Page
): Checked => {
  let filled: string;
  let url: URL;
  let outline: URL;
  try {
    filled = address.replace(PLACEHOLDER, (_, name) =>
      encodeURIComponent(valueOf(name.trim()))
    );
    url = new URL(filled, base);
    outline = new URL(address.replace(PLACEHOLDER, "x"), base);
  } catch {
    return { problem: "it is no address, or a value can't be a part of it" };
  }
  if (!/^https?:$/.test(url.protocol))
    return { problem: "it is no web address" };
  if (url.username || url.password)
    return { problem: "it holds a user name or password" };
  if (url.origin !== outline.origin)
    return { problem: "a placeholder can't be a part of the site's name" };
  const problem = problemWithPath(filled.split(/[?#]/)[0]);
  if (problem) return { problem };

  const lists = (entry: string, matches: (allowed: URL) => boolean) => {
    try {
      const allowed = new URL(entry, base);
      return allowed.origin === url.origin && matches(allowed);
    } catch {
      return false;
    }
  };

  if (
    allowedOrigins &&
    url.origin !== origin &&
    !allowedOrigins.some((entry) => lists(entry, () => /^\w+:/.test(entry)))
  )
    return {
      problem: `its site is not in allowedOrigins. To allow it, add "${url.origin}" there`,
    };

  const isListed = [allowedEndpoints ?? []]
    .flat()
    .some((entry) =>
      lists(
        entry,
        ({ pathname, search, hash }) =>
          !search &&
          !hash &&
          (url.pathname === pathname ||
            (entry.endsWith("/") && url.pathname.startsWith(pathname)))
      )
    );
  if (!isListed) {
    // Without the values, which are nobody's business in a console.
    const [fixed] = address.split(/\{\{|[?#]/);
    const { pathname } = new URL(
      address[fixed.length] === "{"
        ? fixed.replace(/[^/]*$/, "") || "."
        : fixed,
      base
    );
    const entry = `${url.origin === origin ? "" : url.origin}${pathname}`;
    return {
      problem: `${
        allowedEndpoints
          ? "it is not in allowedEndpoints"
          : "events send nothing as long as the app does not set allowedEndpoints"
      }. To allow it, add "${entry}" to the prop allowedEndpoints of the outermost DynamicForm or FormProvider${
        [allowedEndpoints].flat().some((entry) => /[?#]/.test(entry ?? ""))
          ? ', where entries can\'t hold "?" or "#"'
          : ""
      }`,
    };
  }
  url.hash = "";
  return { url };
};
