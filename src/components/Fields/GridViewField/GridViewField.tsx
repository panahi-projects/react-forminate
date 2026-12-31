import { focusWithin } from "../focusWithin";
import { useField, useForm } from "@/hooks";
import { useClassNames } from "@/hooks/useClassNames";
import { useDebouncedCallback } from "@/hooks/useDebouncedCallback";
import { useFormStore } from "@/hooks/formStoreHooks";
import { loadOptionsStatus, useFieldStatus } from "@/hooks/useFieldStatus";
import { GridViewFieldType } from "@/types";
import {
  debounceOf,
  DEFAULT_DEBOUNCE,
  findFieldById,
  isAllowedUrl,
  warnOnce,
} from "@/utils";
import React, { useEffect, useMemo, useRef, useState } from "react";
import "./GridViewStyle.css";

interface GridItem {
  label: string;
  value: any;
  [key: string]: any;
}

const GridViewField: React.FC<GridViewFieldType> = (props) => {
  const { fieldId, label, className, styles, itemsClassName, itemsStyles } =
    props;
  // disableDefaultStyling has never applied here; theme.unstyled does.
  const cn = useClassNames({ type: props.type, classNames: props.classNames });
  const { values, setValue, dynamicOptions, fetchDynamicOptions, formSchema } =
    useForm();
  const { htmlHandlers, customHandlers } = useField(props).eventHandlers;
  const disabled = props.disabled === true;

  // Recursive: a gridview can sit inside a group or container.
  const field = findFieldById(fieldId, formSchema.fields);
  const { endpoint, pagination, dependsOn, fetchOnInit, transformResponse } =
    (field as GridViewFieldType | null)?.dynamicOptions ?? {};
  const StatusView = useFieldStatus(loadOptionsStatus)[0]?.OptionsStatusView;
  const limit = pagination?.limit || 10;
  const startPage = pagination?.startPage ?? 1;

  // The values that the shown items belong to.
  const dependencies = JSON.stringify(
    [dependsOn ?? []].flat().map((id) => values[id])
  );
  const latestDependencies = useRef(dependencies);
  latestDependencies.current = dependencies;
  const [query, setQuery] = useState({ page: 1, dependencies });
  const { page } = query;
  // The page as the API counts it.
  const apiPage = page - 1 + startPage;
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const firstQuery = useRef(query);
  const shownDependencies = useRef(dependencies);
  const lastRequest = useRef({});
  const isIgnored = useRef(false);
  const latestValue = useRef(values[fieldId]);
  latestValue.current = values[fieldId];
  const previousValue = useRef(values[fieldId]);
  // The choice made among the items of the previous dependencies. A value set
  // along with them or later, as resetForm does, can be on another page.
  const oldChoice = useRef<unknown>(undefined);
  const { store, actions } = useFormStore();
  const { pending } = store;
  // Missing if a provider without ours loads the options with its own code.
  const sites = actions.observer?.form?.latest.current.access.sites;
  const finishUpdate = useRef(() => {});

  const items: GridItem[] = (failed ? [] : (dynamicOptions[fieldId] ?? [])).map(
    (item) =>
      item && typeof item === "object" ? item : { label: item, value: item }
  );

  const fetchData = async () => {
    const request = (lastRequest.current = {});
    isIgnored.current = false;
    setLoading(true);
    const options: unknown = await fetchDynamicOptions(fieldId, values, {
      page: apiPage,
      limit,
    });
    // Another page was asked for in the meantime.
    if (request !== lastRequest.current) return;
    // These items belong to other dependencies than the current ones, which
    // startOver requests in a moment. Until then it goes on loading.
    isIgnored.current = query.dependencies !== latestDependencies.current;
    if (isIgnored.current) return;
    setLoading(false);
    setFailed(!Array.isArray(options));

    if (shownDependencies.current === query.dependencies) return;
    shownDependencies.current = query.dependencies;
    pending?.delete(shownDependencies);
    finishUpdate.current();
    const { current } = latestValue;
    const isOffered =
      Array.isArray(options) &&
      options.some((item) => (item?.value ?? item) === current);
    if (
      current !== undefined &&
      current !== "" &&
      current === oldChoice.current &&
      !isOffered
    )
      setValue(fieldId, "");
  };

  useEffect(() => {
    if (query !== firstQuery.current || fetchOnInit !== false) fetchData();
  }, [query]);

  // Typing in the field it depends on must not send a request per key.
  const delays = useMemo(
    () =>
      [dependsOn ?? []]
        .flat()
        .map((id) =>
          debounceOf(findFieldById(id, formSchema.fields), formSchema)
        ),
    [formSchema, dependsOn]
  );
  const goToStart = (next: string) => {
    const isForced = isIgnored.current;
    setQuery((q) =>
      q.dependencies === next && !isForced ? q : { page: 1, dependencies: next }
    );
  };
  const startOver = useDebouncedCallback(
    goToStart,
    Math.max(...delays.map((delay) => delay ?? DEFAULT_DEBOUNCE), 0)
  );
  useEffect(() => {
    oldChoice.current =
      values[fieldId] === previousValue.current ? values[fieldId] : undefined;
    startOver(dependencies);
  }, [dependencies]);
  useEffect(() => {
    previousValue.current = values[fieldId];
  });
  // With a debounce of its own, a submit waits for the items of the latest
  // dependencies, as for the options of the other fields.
  const isDebounced = delays.some((delay) => delay !== undefined);
  useEffect(() => {
    if (!isDebounced || !pending || dependencies === shownDependencies.current)
      return;
    const update = () =>
      new Promise<void>((resolve) => {
        finishUpdate.current = resolve;
        goToStart(dependencies);
      });
    pending.set(shownDependencies, update);
    return () => {
      pending.delete(shownDependencies);
      finishUpdate.current();
    };
  }, [dependencies, isDebounced, pending]);

  // A stored function could put the answer of the server into the address.
  const isBlocked = (image: unknown) => {
    if (
      !(transformResponse as { isStored?: boolean })?.isStored ||
      (typeof image === "string" &&
        (/^data:/i.test(image) || isAllowedUrl(image, sites)))
    )
      return false;
    warnOnce(
      `The images of "${fieldId}" are not shown: their site is not in allowedOrigins or allowedEndpoints.`
    );
    return true;
  };

  const handleSelect = (item: GridItem) => {
    if (disabled) return;
    if (dependencies !== shownDependencies.current)
      oldChoice.current = item.value;
    setValue(fieldId, item.value);
    customHandlers.onValueChange(item.value);
  };

  const handleItemKeyDown = (
    e: React.KeyboardEvent<HTMLDivElement>,
    item: GridItem
  ) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleSelect(item);
    }
  };

  const goTo = (next: number) => setQuery((q) => ({ ...q, page: next }));

  const ariaProps = Object.fromEntries(
    Object.entries(props).filter(([key]) => key.startsWith("aria-"))
  );

  return (
    <>
      <div
        id={fieldId}
        className={cn("grid", "grid-view-container", className)}
        style={styles}
        role="radiogroup"
        aria-label={label as string}
        {...ariaProps}
        aria-disabled={disabled || undefined}
        aria-busy={loading || undefined}
        {...focusWithin(htmlHandlers)}
      >
        {!loading &&
          items.map((item) => (
            <div
              key={item.value}
              className={cn(
                "gridItem",
                `grid-item-wrapper ${values[fieldId] === item.value ? "selected" : ""}`,
                itemsClassName
              )}
              style={itemsStyles}
              role="radio"
              aria-checked={values[fieldId] === item.value}
              tabIndex={disabled ? -1 : 0}
              onClick={() => handleSelect(item)}
              onKeyDown={(e) => handleItemKeyDown(e, item)}
            >
              {item.image && !isBlocked(item.image) && (
                <img
                  src={item.image}
                  alt={item.label}
                  className={cn("gridImage", "grid-view-image")}
                />
              )}
              <div className={cn("gridLabel", "grid-item-label")}>
                {item.label}
              </div>
              {item.price && (
                <div className={cn("gridPrice", "grid-item-price")}>
                  ${item.price}
                </div>
              )}
            </div>
          ))}
      </div>

      {StatusView && (
        <StatusView
          field={props}
          state={
            loading
              ? "loading"
              : failed && endpoint
                ? "failed"
                : dynamicOptions[fieldId] && !items.length
                  ? "empty"
                  : undefined
          }
          onRetry={fetchData}
          loadingClassName="grid-view-loading"
        />
      )}

      <div className={cn("pagination", "grid-view-pagination")}>
        <button
          type="button"
          className={cn("pageButton", "grid-view-button")}
          onClick={() => goTo(page - 1)}
          disabled={page <= 1 || loading}
        >
          Previous
        </button>
        <span>Page {page}</span>
        <button
          type="button"
          className={cn("pageButton", "grid-view-button")}
          onClick={() => goTo(page + 1)}
          disabled={Boolean(
            loading || (pagination?.maxPage && apiPage >= pagination.maxPage)
          )}
        >
          Next
        </button>
      </div>
    </>
  );
};

export default React.memo(GridViewField);
