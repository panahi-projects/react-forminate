import { focusWithin } from "../focusWithin";
import { useField, useForm } from "@/hooks";
import { useClassNames } from "@/hooks/useClassNames";
import { useDebouncedCallback } from "@/hooks/useDebouncedCallback";
import { GridViewFieldType } from "@/types";
import { findFieldById } from "@/utils";
import React, { useEffect, useRef, useState } from "react";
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
  const { pagination, dependsOn, fetchOnInit } =
    (field as GridViewFieldType | null)?.dynamicOptions ?? {};
  const limit = pagination?.limit || 10;
  const startPage = pagination?.startPage ?? 1;

  // The values that the shown items belong to.
  const dependencies = JSON.stringify(
    [dependsOn ?? []].flat().map((id) => values[id])
  );
  const [query, setQuery] = useState({ page: 1, dependencies });
  const { page } = query;
  // The page as the API counts it.
  const apiPage = page - 1 + startPage;
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const firstQuery = useRef(query);
  const shownDependencies = useRef(dependencies);
  const lastRequest = useRef({});
  const latestValue = useRef(values[fieldId]);
  latestValue.current = values[fieldId];
  const previousValue = useRef(values[fieldId]);
  // A value set together with the dependencies, as resetForm does, belongs to
  // the new items. It can be on another page, so it is not cleared.
  const newValue = useRef<unknown>(undefined);

  const items: GridItem[] = (failed ? [] : (dynamicOptions[fieldId] ?? [])).map(
    (item) =>
      item && typeof item === "object" ? item : { label: item, value: item }
  );

  const fetchData = async () => {
    const request = (lastRequest.current = {});
    setLoading(true);
    const options: unknown = await fetchDynamicOptions(fieldId, values, {
      page: apiPage,
      limit,
    });
    // Another page was asked for in the meantime.
    if (request !== lastRequest.current) return;
    setLoading(false);
    setFailed(!Array.isArray(options));

    if (shownDependencies.current === query.dependencies) return;
    shownDependencies.current = query.dependencies;
    const { current } = latestValue;
    const isOffered =
      Array.isArray(options) &&
      options.some((item) => (item?.value ?? item) === current);
    if (
      current !== undefined &&
      current !== "" &&
      current !== newValue.current &&
      !isOffered
    )
      setValue(fieldId, "");
  };

  useEffect(() => {
    if (query !== firstQuery.current || fetchOnInit !== false) fetchData();
  }, [query]);

  // Typing in the field it depends on must not send a request per key.
  const startOver = useDebouncedCallback(
    (next: string) =>
      setQuery((q) =>
        q.dependencies === next ? q : { page: 1, dependencies: next }
      ),
    500
  );
  useEffect(() => {
    if (values[fieldId] !== previousValue.current)
      newValue.current = values[fieldId];
    else if (dependencies !== query.dependencies) newValue.current = undefined;
    startOver(dependencies);
  }, [dependencies]);
  useEffect(() => {
    previousValue.current = values[fieldId];
  });

  const handleSelect = (item: GridItem) => {
    if (disabled) return;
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
        {loading ? (
          <div className="grid-view-loading">Loading...</div>
        ) : (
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
              {item.image && (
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
          ))
        )}
      </div>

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
