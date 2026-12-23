import {
  FormDataCollectionType,
  GridViewFieldType,
  SelectFieldType,
} from "@/types";
import { findFieldById } from "@/utils";
import { useRef, useState } from "react";

// A whole address in front is left alone; anywhere else a value is one part of
// the URL and must not add to it.
const fillEndpoint = (endpoint: string, values: Record<string, any>) =>
  endpoint.replace(/\{\{(.*?)\}\}/g, (_, key: string, position: number) => {
    const value = String(values[key] ?? "");
    return position ? encodeURIComponent(value) : value;
  });

const withBaseUrl = (url: string, baseUrl?: string) =>
  !baseUrl || /^([a-z][a-z\d+.-]*:|\/\/)/i.test(url)
    ? url
    : `${baseUrl.replace(/\/+$/, "")}/${url.replace(/^\/+/, "")}`;

export const useDynamicOptions = (formSchema: FormDataCollectionType) => {
  const [dynamicOptions, setDynamicOptions] = useState<Record<string, any[]>>(
    {}
  );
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

    const url = withBaseUrl(
      fillEndpoint(config.endpoint, allValues),
      formSchema.baseUrl
    );

    const searchParams = new URLSearchParams();

    if (config.params) {
      for (const [key, ref] of Object.entries(config.params)) {
        const val = allValues[ref as string];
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
      let data = await attemptFetch().catch((error) => {
        // Replaced by a newer request, not failed.
        if (controller.signal.aborted) throw error;
        console.warn(`[Retry] Failed fetching ${fieldId}, retrying...`);
        return attemptFetch();
      });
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
      return transformed;
    } catch (err) {
      if (!controller.signal.aborted)
        console.error(`Failed to fetch dynamicOptions for ${fieldId}`, err);
    }
  };

  const dropDynamicOptions = (fieldId: string) => {
    abortControllers.current[fieldId]?.abort();
    setDynamicOptions(({ [fieldId]: _dropped, ...rest }) => rest);
  };

  return { dynamicOptions, fetchDynamicOptions, dropDynamicOptions };
};
