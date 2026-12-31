import { EventRequest, RequestAccessProps } from "@/types";
import { withBaseUrl } from "@/utils";
import { Answer, createBudget, isPlain, Reader, toText } from "./placeholders";
import { checkAddress, METHODS, problemWithHeader } from "./requestAccess";

const MAX_TIME = 30_000;

/** A number of milliseconds, but not one that a timer takes for 0. */
export const msOf = (value: unknown, otherwise: number) =>
  typeof value === "number" && value >= 0
    ? Math.min(value, MAX_TIME)
    : otherwise;

// One after the other, so that the app's own headers replace those of the
// schema, however they are written. `new Headers` would join the two.
const mergeHeaders = (...parts: (HeadersInit | undefined)[]) => {
  const headers = new Headers();
  for (const part of parts)
    new Map<string, string | undefined>(
      part instanceof Headers || Array.isArray(part)
        ? (part as [string, string][])
        : Object.entries(part ?? {})
    ).forEach((value, name) =>
      value == null ? headers.delete(name) : headers.set(name, value)
    );
  return headers;
};

/** Everything about the request, or an error that says why there is none. */
const prepare = (
  request: EventRequest,
  { valueOf, fill }: Reader,
  access: RequestAccessProps,
  baseUrl?: string
): { url: string; init: RequestInit } => {
  const { endpoint, query, body } = request;
  if (typeof endpoint !== "string" || !endpoint)
    throw new Error("It has no endpoint.");
  const address = withBaseUrl(endpoint, baseUrl);
  // For the whole address: the query is a part of it.
  const left = createBudget();
  const checked = checkAddress(
    address,
    (name) => toText(valueOf(name), left),
    access,
    {
      base: document.baseURI,
      origin: location.origin,
    }
  );
  if (checked.problem !== undefined)
    throw new Error(`"${address}" is refused: ${checked.problem}.`);
  const { url } = checked;
  if (query !== undefined) {
    const params = fill(query);
    if (!isPlain(params)) throw new Error("Its query has to be an object.");
    const added = new URLSearchParams();
    // The name is in the address once per item, so it is paid each time.
    for (const [name, value] of Object.entries(params))
      for (const item of [value].flat())
        if (item != null) added.append(toText(name, left), toText(item, left));
    // What is there already stays as it is written.
    url.search = [url.search.slice(1), `${added}`].filter(Boolean).join("&");
  }

  const method = String(request.method ?? "GET").toUpperCase();
  if (!METHODS.includes(method))
    throw new Error(`Its method has to be one of ${METHODS.join(", ")}.`);
  const hasBody = body !== undefined;
  if (hasBody && method === "GET")
    throw new Error("A GET request has no body. Use query, or another method.");

  const headers: Record<string, string> = hasBody
    ? { "content-type": "application/json" }
    : {};
  for (const [name, value] of Object.entries(request.headers ?? {})) {
    const problem = problemWithHeader(name, value);
    if (problem) throw new Error(`Its header "${name}": ${problem}`);
    headers[name.toLowerCase()] = value;
  }
  return {
    url: url.href,
    init: {
      method,
      headers,
      // The cookies of the page's own site go to that site only.
      credentials: "same-origin",
      ...(hasBody && { body: JSON.stringify(fill(body)) }),
    },
  };
};

/**
 * Sends a request that a schema describes. An `error` says why there is no
 * answer that can be used. Rejects only if `signal` is aborted.
 */
export const sendRequest = async (
  request: EventRequest,
  {
    reader,
    access,
    baseUrl,
    signal,
  }: {
    reader: Reader;
    access: RequestAccessProps;
    baseUrl?: string;
    signal: AbortSignal;
  }
): Promise<Answer & { error?: unknown }> => {
  const attempt = new AbortController();
  const abort = () => attempt.abort();
  const timer = setTimeout(abort, msOf(request.timeout, MAX_TIME));
  signal.addEventListener("abort", abort);

  const send = async () => {
    const { url, init } = prepare(request, reader, access, baseUrl);
    const changes = (await access.onRequest?.(url, init)) ?? undefined;
    if (changes === false) throw new Error("onRequest refused it.");
    // It may have taken a while.
    if (attempt.signal.aborted) throw new Error("It is too late.");
    const answer = await fetch(url, {
      ...init,
      ...changes,
      headers: mergeHeaders(init.headers, changes?.headers),
      signal: attempt.signal,
      // An allowed server could pass everything on to any other one.
      redirect: "error",
    });
    if (answer.redirected) throw new Error("It was redirected.");
    const { status, ok } = answer;
    const text = await answer.text();
    if (!text && ok) return { status };
    try {
      return {
        status,
        response: JSON.parse(text),
        ...(!ok && { error: `The server answered with status ${status}.` }),
      };
    } catch {
      return {
        status,
        error: ok
          ? "The answer is not JSON."
          : `The server answered with status ${status}.`,
      };
    }
  };

  try {
    // Not every wrapper around fetch heeds the signal.
    return await Promise.race([
      send(),
      new Promise<never>((_, reject) =>
        attempt.signal.addEventListener("abort", () =>
          reject(new Error("There was no answer in time."))
        )
      ),
    ]);
  } catch (error) {
    if (signal.aborted) throw error;
    return { error };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
};
