import wrapperStyles from "@/components/FieldWrapper/FieldWrapper.module.css";
import { useFormStore, useFormWatch } from "@/hooks/formStoreHooks";
import { useClassNames } from "@/hooks/useClassNames";
import { BaseField, dynamicOptionsType, OptionsStatusType } from "@/types";
import { asNode, focusableIn } from "@/utils";
import React, { useEffect, useRef, useState } from "react";

const DEFAULT_TEXTS = {
  loadingText: "Loading...",
  emptyText: "No options available.",
  errorText: "The options could not be loaded.",
  retryText: "Try again",
};

type FieldWithOptions = BaseField & { dynamicOptions?: dynamicOptionsType };

interface OptionsStatusViewProps {
  field: FieldWithOptions;
  state?: "loading" | "failed" | "empty";
  onRetry: () => void;
  /** Milliseconds before the loading text shows. */
  delay?: number;
  loadingClassName?: string;
}

/** Says why a field has no options to choose from, and tries again. */
export const OptionsStatusView: React.FC<OptionsStatusViewProps> = ({
  field,
  state,
  onRetry,
  delay = 0,
  loadingClassName,
}) => {
  const { fieldId, dynamicOptions } = field;
  const status: OptionsStatusType = {
    ...DEFAULT_TEXTS,
    ...useFormStore().formOptions?.dynamicOptionsStatus,
    ...dynamicOptions?.status,
  };
  const cn = useClassNames({ type: field.type, classNames: field.classNames });
  const statusRef = useRef<HTMLSpanElement>(null);
  const [isSlow, setIsSlow] = useState(!delay);
  // The button keeps the focus while it tries again.
  const [isRetry, setIsRetry] = useState(false);
  const isLoading = state === "loading";
  const wasLoading = useRef(false);

  useEffect(() => {
    if (!isLoading || !delay) return;
    const timer = setTimeout(() => setIsSlow(true), delay);
    return () => {
      clearTimeout(timer);
      setIsSlow(false);
    };
  }, [isLoading, delay]);

  useEffect(() => {
    // The click renders once before the loading starts.
    const hasEnded = wasLoading.current && !isLoading;
    wasLoading.current = isLoading;
    if (!hasEnded || !isRetry) return;
    setIsRetry(false);
    if (state === "failed") return;
    // The button is gone, and the focus with it, unless the user moved on. A
    // grid shows its items a moment later.
    setTimeout(() => {
      const status = statusRef.current;
      if (!status) return;
      const root = status.getRootNode() as Document | ShadowRoot;
      const { activeElement } = root;
      if (activeElement && activeElement !== document.body) return;
      const element = root.getElementById(fieldId);
      ((element && focusableIn(element)) ?? status).focus();
    });
  }, [isLoading, isRetry, state, fieldId]);

  if (status.visible === false) return null;

  const text = {
    loading: isSlow || isRetry ? status.loadingText : undefined,
    failed: status.errorText,
    empty: status.emptyText,
  }[state!];
  const hasRetry = state === "failed" || (isLoading && isRetry);

  return (
    <div
      className={
        state &&
        cn(
          "optionsStatus",
          (isLoading && loadingClassName) ||
            wrapperStyles[state === "failed" ? "errorMessage" : "description"]
        )
      }
    >
      <span
        id={`${fieldId}-status`}
        role="status"
        ref={statusRef}
        tabIndex={-1}
      >
        {asNode(text)}
      </span>{" "}
      {hasRetry && (
        <button
          type="button"
          className={cn("optionsRetry", "grid-view-button")}
          aria-disabled={isLoading || undefined}
          aria-describedby={`${fieldId}-status`}
          onClick={() => {
            if (isLoading) return;
            setIsRetry(true);
            onRetry();
          }}
        >
          {asNode(status.retryText) || DEFAULT_TEXTS.retryText}
        </button>
      )}
    </div>
  );
};

/** The status of a select, multiSelect, radio or checkbox field. */
const OptionsStatus: React.FC<{ field: FieldWithOptions }> = ({ field }) => {
  const watcher = useFormWatch();
  const { fieldId } = field;
  const loaded: unknown[] | undefined = watcher.get("dynamicOptions", fieldId);
  const state = watcher.get("dynamicOptionsState", fieldId);
  return (
    <OptionsStatusView
      field={field}
      state={state ?? (loaded && !loaded.length ? "empty" : undefined)}
      onRetry={() =>
        watcher.context.actions.fetchDynamicOptions(
          fieldId,
          watcher.store.getState().values
        )
      }
      delay={300}
    />
  );
};

export default OptionsStatus;
