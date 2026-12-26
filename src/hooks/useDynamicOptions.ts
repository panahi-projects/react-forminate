import { AllowedOriginsContext } from "@/context/formStore";
import {
  DynamicOptionsStateType,
  FormDataCollectionType,
  GridViewFieldType,
  SelectFieldType,
} from "@/types";
import { findFieldById, isPasswordField, withBaseUrl } from "@/utils";
import { useContext, useRef, useState } from "react";

// A whole address in front is left alone; anywhere else a value is one part of
// the URL and must not add to it.
const fillEndpoint = (endpoint: string, valueOf: (key: string) => unknown) =>
  endpoint.replace(/\{\{(.*?)\}\}/g, (_, key: string, position: number) => {
    const value = String(valueOf(key) ?? "");
    return position ? encodeURIComponent(value) : value;
  });

// Resolved as fetch does it, so "//host", "/\\host" and a URL typed into a
// {{placeholder}} are judged by where they really lead.
const isAllowedUrl = (url: string, allowedOrigins?: string[]) => {
  if (!allowedOrigins) return true;
  try {
    const { origin } = new URL(url, document.baseURI);
    return (
      origin === location.origin ||
      allowedOrigins.some((allowed) => new URL(allowed).origin === origin)
    );
  } catch {
    return false;
  }
};

export const useDynamicOptions = (
  formSchema: FormDataCollectionType,
  ownAllowedOrigins?: string[]
) => {
  const inheritedOrigins = useContext(AllowedOriginsContext);
  const allowedOrigins = ownAllowedOrigins ?? inheritedOrigins;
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
    if (!config || !config.endpoint) return;

    abortControllers.current[fieldId]?.abort();
    const controller = new AbortController();
    abortControllers.current[fieldId] = controller;

    const valueOf = (key: unknown) => {
      // A list with one id would be read as that id.
      if (typeof key !== "string") return;
      if (!isPasswordField(key, formSchema.fields)) return allValues[key];
      console.warn(`react-forminate: the password "${key}" is not sent.`);
    };

    const url = withBaseUrl(
      fillEndpoint(config.endpoint, valueOf),
      formSchema.baseUrl
    );

    const searchParams = new URLSearchParams();

    if (config.params) {
      for (const [key, ref] of Object.entries(config.params)) {
        const val: any = valueOf(ref);
        if (val !== undefined) searchParams.append(key, val);
      }
    }

    const paginationCfg = config.pagination;
    const limit = pagination?.limit ?? paginationCfg?.limit ?? 10;
    const startPage = paginationCfg?.startPage ?? 1;
    const page = pagination?.page ?? startPage;
    const pageMode = paginationCfg?.pageMode ?? "page";

    if (pageMode === "skip") {
      const skipKey = paginationCfg?.skipKey || "skip";
      const skip = (page - startPage) * limit;
      searchParams.set(skipKey, String(skip));
    } else {
      const pageKey = paginationCfg?.pageKey || "page";
      searchParams.set(pageKey, String(page));
    }

    const limitKey = paginationCfg?.limitKey || "limit";
    searchParams.set(limitKey, String(limit));

    const finalUrl = searchParams.toString()
      ? `${url}${url.includes("?") ? "&" : "?"}${searchParams.toString()}`
      : url;

    const isRefresh = loadedFrom.current[fieldId] === finalUrl;
    // A refresh can replace a request for other options that was loading.
    setState(fieldId, isRefresh ? undefined : "loading");

    const attemptFetch = async (): Promise<any> => {
      if (paginationCfg?.maxPage && page > paginationCfg.maxPage) {
        throw new Error("Max page limit reached");
      }
      const response = await fetch(finalUrl, {
        method: config.method || "GET",
        headers: config.headers || {},
        signal: controller.signal,
      });
      if (response.ok === false)
        throw new Error(`The server answered with status ${response.status}`);
      return response.json();
    };

    try {
      if (!isAllowedUrl(finalUrl, allowedOrigins))
        throw new Error(`"${config.endpoint}" is not in allowedOrigins.`);
      let data = await attemptFetch().catch((error) => {
        // Replaced by a newer request, not failed.
        if (controller.signal.aborted) throw error;
        console.warn(`[Retry] Failed fetching ${fieldId}, retrying...`);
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
        throw new Error(
          "The options are not a list. Check resultPath and transformResponse."
        );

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

  const dropDynamicOptions = (fieldId: string, state?: "failed") => {
    cancelDynamicOptions(fieldId, state);
    delete loadedFrom.current[fieldId];
    setDynamicOptions(({ [fieldId]: _dropped, ...rest }) => rest);
  };

  return {
    dynamicOptions,
    dynamicOptionsState,
    fetchDynamicOptions,
    cancelDynamicOptions,
    dropDynamicOptions,
  };
};
