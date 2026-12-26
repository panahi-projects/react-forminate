import { Control } from "@/components/StyledElements";
import { useFormTheme } from "@/context/FormTheme";
import { PropertyProcessor } from "@/helpers/propertyProcessor";
import { useFormWatch } from "@/hooks/formStoreHooks";
import { useClassNames } from "@/hooks/useClassNames";
import { FormDataCollectionType } from "@/types";
import { asNode, asStyle } from "@/utils/globalUtils";
import { resolveCondition } from "@/utils/conditionUtils";
import React from "react";

/** Whether `options.submit.disabled` keeps the form from being submitted. */
export const isSubmitDisabled = (
  formSchema: FormDataCollectionType,
  values: Record<string, any>,
  reads: Set<string | undefined> = new Set()
): boolean => {
  const value = PropertyProcessor.process(
    formSchema.options?.submit?.disabled,
    { fieldId: "options", values, formSchema },
    reads,
    "submit.disabled"
  );
  // What can't be told must not let through what it should have stopped.
  return !!resolveCondition(value, values, reads, true);
};

interface SubmitButtonProps {
  formData: FormDataCollectionType;
  isLoading?: boolean;
  /** The promise of onSubmit is pending. */
  isPending: boolean;
}

// On its own, so that only the button renders again when a value that disables
// it changes.
const SubmitButton: React.FC<SubmitButtonProps> = React.memo(
  ({ formData, isLoading, isPending }) => {
    const watcher = useFormWatch();
    const { unstyled } = useFormTheme();
    const cn = useClassNames();
    const { submit, disableDefaultStyling } = formData.options ?? {};

    const reads = new Set<string | undefined>();
    const disabled =
      isSubmitDisabled(formData, watcher.store.getState().values, reads) ||
      isLoading;
    reads.forEach((key) => watcher.watch("values", key));

    return (
      <div className={unstyled ? undefined : "form-submit-container"}>
        {submit?.component ?? (
          <div
            className={cn(
              "submitContainer",
              "submit-button-container",
              submit?.containerClassName
            )}
            style={asStyle(submit?.containerStyles)}
          >
            <Control
              control="button"
              styleSlot="submit"
              field={{ disableDefaultStyling }}
              defaultClass="submit-button"
              type="submit"
              className={submit?.className}
              style={asStyle(submit?.styles)}
              disabled={disabled}
              // While pending it keeps the focus, which `disabled` would take.
              aria-disabled={disabled || isPending}
            >
              {isLoading || isPending
                ? asNode(submit?.loadingText) || "Submitting..."
                : submit?.text || "Submit"}
            </Control>
          </div>
        )}
      </div>
    );
  }
);

SubmitButton.displayName = "SubmitButton";
export default SubmitButton;
