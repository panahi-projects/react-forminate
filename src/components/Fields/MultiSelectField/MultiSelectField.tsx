import React, {
  useState,
  useEffect,
  useMemo,
  useRef,
  KeyboardEvent,
} from "react";
import { focusWithin } from "../focusWithin";
import { iconOf } from "../iconOf";
import { useField } from "@/hooks";
import { useFormTheme } from "@/context/FormTheme";
import { useClassNames } from "@/hooks/useClassNames";
import { MultiSelectFieldType } from "@/types";
import { asChoices, asNode } from "@/utils";
import "../../StyledElements/FieldStyles.css";

const NOTHING: any[] = [];

const MultiSelectField: React.FC<MultiSelectFieldType> = (props) => {
  const {
    processedProps,
    fieldParams,
    eventHandlers,
    fieldValue,
    fieldId,
    fieldErrors,
    setValue,
    validateField,
  } = useField<MultiSelectFieldType, HTMLInputElement>(props);

  // disableDefaultStyling has never applied here; theme.unstyled does.
  const cn = useClassNames({ type: props.type, classNames: props.classNames });
  const { unstyled } = useFormTheme();
  const [isOpen, setIsOpen] = useState(false);
  // What is in the search box, and what the options are filtered by.
  const [searchText, setSearchText] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [focusedIndex, setFocusedIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const controlRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const disabled = processedProps.disabled === true;
  const { customHandlers, htmlHandlers } = eventHandlers;
  const { onChange: _onChange, onKeyDown, ...wrapperHandlers } = htmlHandlers;

  const selectedValues = useMemo<any[]>(() => {
    if (Array.isArray(fieldValue)) return fieldValue;
    return fieldValue || fieldValue === 0 ? [fieldValue] : NOTHING;
  }, [fieldValue]);

  // Normalize options
  const normalizedOptions = useMemo(
    () => asChoices(processedProps.options),
    [processedProps.options]
  );

  const debounceSearch = processedProps.debounceSearch;
  useEffect(() => {
    if (!searchText || !debounceSearch) {
      setSearchTerm(searchText);
      return;
    }
    const timer = setTimeout(() => setSearchTerm(searchText), debounceSearch);
    return () => clearTimeout(timer);
  }, [searchText, debounceSearch]);

  // Filter options
  const filteredOptions = useMemo(() => {
    if (!searchTerm) return normalizedOptions;
    return normalizedOptions.filter((option) =>
      String(option.label).toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [normalizedOptions, searchTerm]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setSearchText("");
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Focus management
  useEffect(() => {
    if (isOpen && searchInputRef.current) {
      searchInputRef.current.focus();
      setFocusedIndex(-1);
    }
  }, [isOpen]);

  // Scroll focused item into view
  useEffect(() => {
    if (focusedIndex >= 0 && dropdownRef.current) {
      const items = dropdownRef.current.querySelectorAll("[role=option]");
      if (items[focusedIndex]) {
        items[focusedIndex].scrollIntoView?.({
          block: "nearest",
          behavior: "smooth",
        });
      }
    }
  }, [focusedIndex]);

  // Callbacks for custom handlers
  useEffect(() => {
    customHandlers.onChangeItems?.(selectedValues, fieldId);
  }, [selectedValues]);

  useEffect(() => {
    customHandlers.onSearch?.(
      normalizedOptions as any[],
      selectedValues,
      fieldId,
      searchTerm
    );
  }, [searchTerm]);

  // Keyboard navigation
  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    onKeyDown?.(e as KeyboardEvent<any>);
    // In the search box a space is part of the text.
    if (e.key === " " && e.target === searchInputRef.current) return;
    if (!isOpen) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        setIsOpen(true);
        e.preventDefault();
      }
      return;
    }

    switch (e.key) {
      case "ArrowDown":
        setFocusedIndex((prev) =>
          Math.min(prev + 1, filteredOptions.length - 1)
        );
        e.preventDefault();
        break;
      case "ArrowUp":
        setFocusedIndex((prev) => Math.max(prev - 1, -1));
        e.preventDefault();
        break;
      case "Enter":
      case " ":
        if (focusedIndex >= 0 && focusedIndex < filteredOptions.length) {
          handleSelect(filteredOptions[focusedIndex].value);
        }
        e.preventDefault();
        break;
      case "Escape":
        setIsOpen(false);
        setSearchText("");
        controlRef.current?.focus();
        e.preventDefault();
        break;
      case "Tab":
        setIsOpen(false);
        setSearchText("");
        break;
    }
  };

  const toggleDropdown = () => {
    if (disabled) return;
    setIsOpen(!isOpen);
    setSearchText("");
  };

  const change = (values: any[]) => {
    setValue(fieldId, values);
    customHandlers.onValueChange(values);
    if (processedProps.validateOnChange) validateField(fieldId, values);
  };

  const remove = (value: any) => {
    change(selectedValues.filter((v) => v !== value));
    customHandlers.onRemoveItems?.([value], fieldId);
  };

  const handleSelect = (value: any) => {
    if (selectedValues.includes(value)) {
      remove(value);
    } else {
      change([...selectedValues, value]);
      customHandlers.onAddItems?.([value], fieldId);
    }
  };

  const removeSelected = (value: any, e: React.MouseEvent) => {
    e.stopPropagation();
    remove(value);
    controlRef.current?.focus();
  };

  const removeAllSelected = (e: React.MouseEvent) => {
    e.stopPropagation();
    change([]);
    customHandlers.onRemoveItems?.(selectedValues, fieldId);
    setIsOpen(false);
    controlRef.current?.focus();
  };

  return (
    <div
      onKeyDown={handleKeyDown}
      role="combobox"
      aria-haspopup="listbox"
      aria-expanded={isOpen}
      aria-owns={`${fieldId}-dropdown`}
      aria-controls={`${fieldId}-dropdown`}
      {...{ ...fieldParams, disabled: undefined }} // not an attribute of a div
      {...(!disabled && {
        ...(wrapperHandlers as React.HTMLAttributes<any>),
        ...focusWithin(htmlHandlers),
      })}
      // fieldParams.className already holds the schema className and the error class.
      className={
        [!unstyled && "multiselect-wrapper", fieldParams.className]
          .filter(Boolean)
          .join(" ") || undefined
      }
      style={{ position: "relative", ...fieldParams.style }}
      ref={containerRef}
    >
      <div
        className={cn(
          "input",
          `form-element multiselect-input-container ${isOpen ? "multiselect-input-container-open" : ""}`,
          "",
          !!fieldErrors
        )}
        data-open={isOpen || undefined}
        ref={controlRef}
        onClick={toggleDropdown}
        tabIndex={disabled ? -1 : 0}
      >
        {selectedValues.length === 0 ? (
          <span className={cn("placeholder", "multiselect-placeholder")}>
            {asNode(processedProps.placeholder) || "Select options"}
          </span>
        ) : (
          selectedValues.map((value) => {
            const option = normalizedOptions.find((opt) => opt.value === value);
            return (
              <div
                key={value}
                className={cn("tag", "multiselect-selected-tag")}
              >
                {option ? option.label : value}
                <button
                  type="button"
                  className={cn("tagRemove", "multiselect-remove-tag")}
                  disabled={disabled}
                  onClick={(e) => removeSelected(value, e)}
                  onKeyDown={(e) => e.key !== "Tab" && e.stopPropagation()}
                  aria-label={`Remove ${option?.label || value}`}
                >
                  {iconOf(processedProps, "remove", "×")}
                </button>
              </div>
            );
          })
        )}
        {processedProps.showClearAll && selectedValues.length > 0 && (
          <button
            type="button"
            className={cn("clearAll", "multiselect-clear-all")}
            disabled={disabled}
            onClick={removeAllSelected}
            aria-label="Clear all selections"
            onKeyDown={(e) => e.stopPropagation()}
          >
            Clear all
          </button>
        )}
        <span
          className={cn(
            "chevron",
            `multiselect-chevron-icon ${isOpen ? "multiselect-chevron-icon-open" : ""}`
          )}
          aria-hidden="true"
        >
          {iconOf(processedProps, "chevron", "▼")}
        </span>
      </div>

      <div
        className={cn("dropdown", "multiselect-dropdown")}
        style={isOpen ? undefined : { display: "none" }}
        ref={dropdownRef}
        role="listbox"
        id={`${fieldId}-dropdown`}
        aria-multiselectable="true"
        // Clicking an option keeps the focus in the search box, so that the
        // field does not count as left.
        onMouseDown={(e) =>
          e.target !== searchInputRef.current && e.preventDefault()
        }
      >
        <div className={cn("search", "multiselect-search-container")}>
          <input
            ref={searchInputRef}
            type="text"
            className={cn("searchInput", "multiselect-search-input")}
            placeholder="Search..."
            value={searchText}
            onChange={(e) => {
              setSearchText(e.target.value);
              setFocusedIndex(-1);
            }}
            onClick={(e) => e.stopPropagation()}
            aria-label="Search options"
          />
        </div>

        {filteredOptions.map((option, index) => (
          <div
            key={option.value}
            className={cn(
              "dropdownOption",
              `multiselect-option-item ${selectedValues.includes(option.value) ? "multiselect-option-selected" : ""} ${index === focusedIndex ? "multiselect-option-focused" : ""}`
            )}
            data-focused={index === focusedIndex || undefined}
            onClick={() => handleSelect(option.value)}
            role="option"
            aria-selected={selectedValues.includes(option.value)}
            id={`${fieldId}-option-${index}`}
          >
            {option.label}
            {selectedValues.includes(option.value) && (
              <> {iconOf(processedProps, "check", "✓")}</>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export default React.memo(MultiSelectField);
