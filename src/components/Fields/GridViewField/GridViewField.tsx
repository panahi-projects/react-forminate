import { FieldWrapper } from "@/components/FieldWrapper";
import { useForm } from "@/hooks";
import { findFieldById } from "@/utils";
import {
  dynamicOptionsType,
  GridViewFieldType,
  TFieldLabel,
  TFieldRequired,
} from "@/types";
import React, { useEffect, useState } from "react";
import "./GridViewStyle.css";
interface DynamicField {
  dynamicOptions?: dynamicOptionsType;
}

interface GridItem {
  label: string;
  value: any;
  [key: string]: any;
}

const GridViewField: React.FC<GridViewFieldType> = ({
  fieldId,
  label,
  required,
  className = "",
  styles = {},
  containerClassName = "",
  containerStyles = {},
  itemsClassName = "",
  itemsStyles = {},
}) => {
  const { values, setValue, dynamicOptions, fetchDynamicOptions, formSchema } =
    useForm();

  const [page, setPage] = useState(1);
  const [items, setItems] = useState<GridItem[]>([]);
  const [loading, setLoading] = useState(false);

  // Recursive: a gridview can sit inside a group or container.
  const field = findFieldById(fieldId, formSchema.fields) as DynamicField;
  const pagination = field?.dynamicOptions?.pagination;
  const limit = pagination?.limit || 10;

  const fetchData = async () => {
    setLoading(true);
    await fetchDynamicOptions(fieldId, values, { page, limit });
    setItems(dynamicOptions[fieldId] || []);
    setLoading(false);
  };

  useEffect(() => {
    if (field?.dynamicOptions?.fetchOnInit !== false) fetchData();
  }, [page]);

  useEffect(() => {
    setItems(dynamicOptions[fieldId] || []);
  }, [dynamicOptions[fieldId]]);

  const handleSelect = (item: GridItem) => {
    setValue(fieldId, item.value);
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

  const handleNext = () => setPage((p) => p + 1);
  const handlePrev = () => setPage((p) => Math.max(p - 1, 1));

  return (
    <FieldWrapper
      id={fieldId}
      label={label as TFieldLabel}
      required={required as TFieldRequired}
      className={containerClassName}
      styles={containerStyles}
    >
      <div
        className={`grid-view-container ${className}`}
        style={styles}
        role="radiogroup"
        aria-label={label as string}
        aria-busy={loading || undefined}
      >
        {loading ? (
          <div className="grid-view-loading">Loading...</div>
        ) : (
          items.map((item) => (
            <div
              key={item.value}
              className={`grid-item-wrapper ${itemsClassName} ${
                values[fieldId] === item.value ? "selected" : ""
              }`}
              style={itemsStyles}
              role="radio"
              aria-checked={values[fieldId] === item.value}
              tabIndex={0}
              onClick={() => handleSelect(item)}
              onKeyDown={(e) => handleItemKeyDown(e, item)}
            >
              {item.image && (
                <img
                  src={item.image}
                  alt={item.label}
                  className="grid-view-image"
                />
              )}
              <div className="grid-item-label">{item.label}</div>
              {item.price && (
                <div className="grid-item-price">${item.price}</div>
              )}
            </div>
          ))
        )}
      </div>

      <div className="grid-view-pagination">
        <button
          type="button"
          className="grid-view-button"
          onClick={handlePrev}
          disabled={page <= 1 || loading}
        >
          Previous
        </button>
        <span className="text-sm">Page {page}</span>
        <button
          type="button"
          className="grid-view-button"
          onClick={handleNext}
          disabled={Boolean(
            loading || (pagination?.maxPage && page >= pagination.maxPage)
          )}
        >
          Next
        </button>
      </div>
    </FieldWrapper>
  );
};

export default React.memo(GridViewField);
