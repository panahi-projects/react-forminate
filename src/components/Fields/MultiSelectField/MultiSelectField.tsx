import React, {
  useState,
  useEffect,
  useMemo,
  useRef,
  KeyboardEvent,
} from "react";
import { useField } from "@/hooks";
import { useDebouncedCallback } from "@/hooks/useDebouncedCallback";
import { useFormTheme } from "@/context/FormTheme";
import { useClassNames } from "@/hooks/useClassNames";
import { MultiSelectFieldType } from "@/types";
import "../../StyledElements/FieldStyles.css";

const MultiSelectField: React.FC<MultiSelectFieldType> = (props) => {
  const {
    processedProps,
    fieldParams,
    eventHandlers,
    fieldValue,
    fieldId,
    dynamicOptions,
    fieldErrors,
    setValue,
    validateField,
  } = useField<MultiSelectFieldType, HTMLInputElement>(props);

  // disableDefaultStyling has never applied here; theme.unstyled does.
  const cn = useClassNames({ type: props.type, classNames: props.classNames });
  const { unstyled } = useFormTheme();
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedValues, setSelectedValues] = useState<string[]>([]);
  const [focusedIndex, setFocusedIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const controlRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Normalize options
  const normalizedOptions = useMemo(() => {
    const rawOptions =
      dynamicOptions?.[fieldId] || processedProps.options || [];
    return rawOptions.map((opt) =>
      typeof opt === "string" ? { label: opt, value: opt } : opt
    );
  }, [dynamicOptions, fieldId, processedProps.options]);

  // Debounced search
  const handleSearchChange = useDebouncedCallback(
    (term: string) => setSearchTerm(term),
    processedProps.debounceSearch || 300
  );

  // Filter options
  const filteredOptions = useMemo(() => {
    if (!searchTerm) return normalizedOptions;
    return normalizedOptions.filter((option) =>
      String(option.label).toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [normalizedOptions, searchTerm]);

  // Initialize selected values
  useEffect(() => {
    if (fieldValue !== undefined) {
      setSelectedValues(Array.isArray(fieldValue) ? fieldValue : [fieldValue]);
    }
  }, [fieldValue]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setSearchTerm("");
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
        items[focusedIndex].scrollIntoView({
          block: "nearest",
          behavior: "smooth",
        });
      }
    }
  }, [focusedIndex]);

  // Callbacks for custom handlers
  useEffect(() => {
    if (eventHandlers.customHandlers?.onChangeItems) {
      eventHandlers.customHandlers.onChangeItems(selectedValues, fieldId);
    }
  }, [selectedValues]);

  useEffect(() => {
    if (eventHandlers.customHandlers?.onSearch) {
      eventHandlers.customHandlers.onSearch(
        normalizedOptions,
        selectedValues,
        fieldId,
        searchTerm
      );
    }
  }, [searchTerm]);

  // Keyboard navigation
  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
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
        setSearchTerm("");
        controlRef.current?.focus();
        e.preventDefault();
        break;
      case "Tab":
        setIsOpen(false);
        setSearchTerm("");
        break;
    }
  };

  const toggleDropdown = () => {
    const newIsOpen = !isOpen;
    setIsOpen(newIsOpen);
    setSearchTerm("");
  };

  const handleSelect = (value: string) => {
    const newSelectedValues = selectedValues.includes(value)
      ? selectedValues.filter((v) => v !== value)
      : [...selectedValues, value];

    setSelectedValues(newSelectedValues);
    setValue(fieldId, newSelectedValues);

    if (processedProps?.validateOnChange) {
      validateField(fieldId, newSelectedValues);
    }
  };

  const removeSelected = (value: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const newSelectedValues = selectedValues.filter((v) => v !== value);
    setSelectedValues(newSelectedValues);
    setValue(fieldId, newSelectedValues);
    controlRef.current?.focus();
  };

  const removeAllSelected = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedValues([]);
    setValue(fieldId, []);
    setIsOpen(false);
  };

  return (
    <div
      onKeyDown={handleKeyDown}
      role="combobox"
      aria-haspopup="listbox"
      aria-expanded={isOpen}
      aria-owns={`${fieldId}-dropdown`}
      aria-controls={`${fieldId}-dropdown`}
      {...fieldParams}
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
        tabIndex={0}
      >
        {selectedValues.length === 0 ? (
          <span className={cn("placeholder", "multiselect-placeholder")}>
            {processedProps.placeholder || "Select options"}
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
                  onClick={(e) => removeSelected(value, e)}
                  onKeyDown={(e) => e.key !== "Tab" && e.stopPropagation()}
                  aria-label={`Remove ${option?.label || value}`}
                >
                  ×
                </button>
              </div>
            );
          })
        )}
        {processedProps.showClearAll && selectedValues.length > 0 && (
          <button
            type="button"
            className={cn("clearAll", "multiselect-clear-all")}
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
          ▼
        </span>
      </div>

      <div
        className={cn("dropdown", "multiselect-dropdown")}
        style={isOpen ? undefined : { display: "none" }}
        ref={dropdownRef}
        role="listbox"
        id={`${fieldId}-dropdown`}
        aria-multiselectable="true"
      >
        <div className={cn("search", "multiselect-search-container")}>
          <input
            ref={searchInputRef}
            type="text"
            className={cn("searchInput", "multiselect-search-input")}
            placeholder="Search..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              handleSearchChange(e.target.value);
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
            {selectedValues.includes(option.value) && " ✓"}
          </div>
        ))}
      </div>
    </div>
  );
};

export default React.memo(MultiSelectField);
