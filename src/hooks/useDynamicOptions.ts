import { RequestAccess, RequestAccessContext } from "@/context/formStore";
import {
  DynamicOptionsStateType,
  FormDataCollectionType,
  GridViewFieldType,
  RequestAccessProps,
  SelectFieldType,
} from "@/types";
import {
  findFieldById,
  isAllowedUrl,
  isPasswordField,
  pickProps,
  withBaseUrl,
} from "@/utils";
import { shownOf } from "@/utils/links";
import { useContext, useRef, useState } from "react";

// A whole address in front is left alone; anywhere else a value is one part of
// the URL and must not add to it.
const fillEndpoint = (endpoint: string, valueOf: (key: string) => unknown) =>
  endpoint.replace(/\{\{(.*?)\}\}/g, (_, key: string, position: number) => {
    const value = String(valueOf(key) ?? "");
    return position ? encodeURIComponent(value) : value;
  });

export const useDynamicOptions = (
  formSchema: FormDataCollectionType,
  ownAllowedOrigins?: string[],
  ownAccess?: RequestAccessProps
) => {
  const access: RequestAccess = {
    ...useContext(RequestAccessContext),
    // One that is not set must not take away what is.
    ...pickProps(
      { allowedOrigins: ownAllowedOrigins, ...ownAccess },
      (_, value) => value
    ),
  };
  const { allowedEndpoints, onRequest } = access;
  // Without the last two, the headers of onRequest or the answer to an event
  // could go to any site.
  const sites = (access.sites =
    access.allowedOrigins ?? allowedEndpoints ?? (onRequest && []));
  const [dynamicOptions, setDynamicOptions] = useState<Record<string, any[]>>(
    {}
  );
  const [dynamicOptionsState, setStates] = useState<DynamicOptionsStateType>(
    {}
  );
  const setState = (fieldId: string, state?: "loading" | "failed") =>
    setStates((prev) => ({ ...prev, [fieldId]: state }));
  // Where the current options came from. To request them again, once they are
  // old, is nothing to tell the user: they stay, even if it fails.
  const loadedFrom = useRef<Record<string, string>>({});
  const abortControllers = useRef<Record<string, AbortController>>({});

  const fetchDynamicOptions = async (
    fieldId: string,
    allValues: Record<string, any> = {},
    pagination?: { page?: number; limit?: number }
  ) => {
    const field = findFieldById(fieldId, formSchema.fields);
    const config = (field as GridViewFieldType | SelectFieldType)
      ?.dynamicOptions;
    if (!config?.endpoint) return;

    abortControllers.current[fieldId]?.abort();
    const controller = new AbortController();
    abortControllers.current[fieldId] = controller;

    // For all values together: one can be long, and many places can use it.
    let left = 100_000;
    const valueOf = (key: unknown) => {
      // A list with one id would be read as that id.
      if (typeof key !== "string" || left < 0) return;
      if (
        !isPasswordField(key, formSchema.fields) &&
        // One of another form with the same provider.
        !shownOf.get(formSchema)?.has(`password/${key}`)
      ) {
        const value = allValues[key];
        left -= String(value ?? "").length;
        return left < 0 ? undefined : value;
      }
      console.warn(`react-forminate: the password "${key}" is not sent.`);
    };

    const url = withBaseUrl(
      fillEndpoint(config.endpoint, valueOf),
      formSchema.baseUrl
    );

    const searchParams = new URLSearchParams();

    for (const [key, ref] of Object.entries(config.params ?? {})) {
      const val: any = valueOf(ref);
      if (val !== undefined) searchParams.append(key, val);
    }

    const {
      limit: ownLimit,
      startPage: ownStartPage,
      pageMode,
      skipKey,
      pageKey,
      limitKey,
      maxPage,
    } = config.pagination ?? {};
    const limit = pagination?.limit ?? ownLimit ?? 10;
    const startPage = ownStartPage ?? 1;
    const page = pagination?.page ?? startPage;

    if (pageMode === "skip")
      searchParams.set(skipKey || "skip", String((page - startPage) * limit));
    else searchParams.set(pageKey || "page", String(page));
    searchParams.set(limitKey || "limit", String(limit));

    const finalUrl = `${url}${url.includes("?") ? "&" : "?"}${searchParams}`;

    const isRefresh = loadedFrom.current[fieldId] === finalUrl;
    // A refresh can replace a request for other options that was loading.
    setState(fieldId, isRefresh ? undefined : "loading");

    const init: RequestInit = {
      method: config.method || "GET",
      headers: config.headers || {},
    };
    let address = finalUrl;
    const attemptFetch = async (): Promise<any> => {
      if (maxPage && page > maxPage) {
        throw new Error("maxPage is reached");
      }
      const response = await fetch(address, {
        ...init,
        signal: controller.signal,
        // It could take the headers of onRequest, or an answer, anywhere.
        redirect: (allowedEndpoints || onRequest) && "error",
      });
      if (response.ok === false)
        throw new Error(`The server answered with status ${response.status}`);
      return response.json();
    };

    try {
      if (left < 0) throw new Error("Its address is too long");
      // As the browser reads it: "//host" looks like an address of the page's
      // own site, and the app may add a token for that.
      if (onRequest) address = new URL(finalUrl, document.baseURI).href;
      if (!isAllowedUrl(address, sites))
        throw new Error(
          `"${config.endpoint}" is not in allowedOrigins or allowedEndpoints`
        );
      // Without it, nothing may delay the request.
      const changes = onRequest && (await onRequest(address, init));
      if (changes === false) throw new Error("onRequest refused it");
      Object.assign(init, changes);
      let data = await attemptFetch().catch((error) => {
        // Replaced by a newer request, not failed.
        if (controller.signal.aborted) throw error;
        console.warn(`Failed to fetch dynamicOptions for ${fieldId}, retrying`);
        return attemptFetch();
      });
      // Not every wrapper around fetch heeds the signal.
      if (controller.signal.aborted) return;
      if (config.resultPath) {
        for (const key of config.resultPath.split(".")) {
          data = data?.[key];
        }
      }

      const transformed = config.transformResponse
        ? config.transformResponse(data)
        : data;
      if (!Array.isArray(transformed))
        throw new Error("No list. Check resultPath and transformResponse.");

      setDynamicOptions((prev) => ({
        ...prev,
        [fieldId]: transformed,
      }));
      loadedFrom.current[fieldId] = finalUrl;
      setState(fieldId);
      return transformed;
    } catch (err) {
      if (controller.signal.aborted) return;
      console.error(`Failed to fetch dynamicOptions for ${fieldId}`, err);
      if (!isRefresh) setState(fieldId, "failed");
    }
  };

  /** Ends a request and keeps the options; returns whether there are any. */
  const cancelDynamicOptions = (fieldId: string, state?: "failed") => {
    setState(fieldId, state);
    abortControllers.current[fieldId]?.abort();
    return fieldId in loadedFrom.current;
  };

  /** Also puts `options` from elsewhere in their place. */
  const dropDynamicOptions = (
    fieldId: string,
    state?: "failed",
    options?: any[]
  ) => {
    cancelDynamicOptions(fieldId, state);
    delete loadedFrom.current[fieldId];
    setDynamicOptions(({ [fieldId]: _dropped, ...rest }) =>
      options ? { ...rest, [fieldId]: options } : rest
    );
  };

  return {
    access,
    dynamicOptions,
    dynamicOptionsState,
    fetchDynamicOptions,
    cancelDynamicOptions,
    dropDynamicOptions,
  };
};
