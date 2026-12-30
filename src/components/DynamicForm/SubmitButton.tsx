import { Control } from "@/components/StyledElements";
import { useFormTheme } from "@/context/FormTheme";
import { processProp } from "@/helpers/propertyProcessor";
import { useFormWatch } from "@/hooks/formStoreHooks";
import { useClassNames } from "@/hooks/useClassNames";
import { FormDataCollectionType, FormFieldType } from "@/types";
import { asNode, asStyle } from "@/utils/globalUtils";
import { resolveCondition } from "@/utils/conditionUtils";
import React, { createContext } from "react";

/**
 * The schema of the DynamicForm around a field. It can differ from the one of
 * the provider, which several of them can share.
 */
export const FormDataContext = createContext<FormDataCollectionType | null>(
  null
);

/** What a field with steps tells a `stepper` field. */
export type StepsState = {
  id: string;
  currentId?: string;
  steps: {
    field: FormFieldType;
    isDone: boolean;
    isVisited: boolean;
    isLocked: boolean;
    /** Can be opened from the current step. */
    isOpen: boolean;
  }[];
  /** Shows a step, after a check if it comes later. */
  open: (stepId: string) => void;
};

export type StepControls = {
  /** Set while a step other than the last one is shown: a submit runs it. */
  next?: () => Promise<null>;
  /** Set while a lock that is not passed yet is at or after the current step. */
  isHeld?: boolean;
  /**
   * Set while a field type is loading: keeps a submit, and the click of a button
   * field that starts one, until all have loaded. Only the last of each runs.
   */
  hold?: (name: "submit" | "click", run: () => unknown) => void;
  /** How often the user pressed "Back". */
  backs?: number;
  /**
   * Set by a button field for the submit that its click starts: whether the
   * user gave that up, or a lock stops it.
   */
  isGivenUp?: () => boolean;
  /** Shows the first field with an error, in whatever step it is. */
  reveal?: () => void;
  /** Made by whichever of the two fields comes first. */
  channel?: { state?: StepsState; listeners: Set<() => void> };
};

/** How a field with steps takes part in the submit of the form around it. */
export const StepsContext = createContext<{
  controls: StepControls;
  /** The field shows the submit button itself, or gives it back. */
  claim: (isClaimed: boolean) => void;
  submitButton: false | React.ReactElement<SubmitButtonProps>;
}>(null!);

/** Whether `options.submit.disabled` keeps the form from being submitted. */
export const isSubmitDisabled = (
  formSchema: FormDataCollectionType,
  values: Record<string, any>,
  reads: Set<string | undefined> = new Set()
): boolean => {
  const value = processProp(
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
  /** The element that says why the last step can't be submitted. */
  lockedId?: string;
}

// On its own, so that only the button renders again when a value that disables
// it changes.
const SubmitButton: React.FC<SubmitButtonProps> = React.memo(
  ({ formData, isLoading, isPending, lockedId }) => {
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
              aria-disabled={disabled || isPending || !!lockedId}
              aria-describedby={lockedId}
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
