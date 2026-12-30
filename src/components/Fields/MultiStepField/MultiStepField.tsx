import { checkValues } from "@/components/DynamicForm/checkValues";
import { StepsContext } from "@/components/DynamicForm/SubmitButton";
import { DynamicFormField } from "@/components/DynamicFormField";
import { Control } from "@/components/StyledElements";
import { useFormTheme } from "@/context/FormTheme";
import { useFormWatch } from "@/hooks/formStoreHooks";
import { useClassNames } from "@/hooks/useClassNames";
import { FormFieldType, MultiStepFieldType } from "@/types";
import { allFields, asList, asNode, focusableIn } from "@/utils";
import { evaluateCondition } from "@/utils/conditionUtils";
import React, {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { elementProps } from "../withoutSchemaProps";

type Shown = { currentId?: string; visited: string[] };

const NOTHING_SHOWN: Shown = { visited: [] };

const idsIn = (step: FormFieldType) =>
  allFields([step]).map((field) => field.fieldId);

const focusField = (fieldId: string) => {
  // A group of checkboxes has no element with the id of the field.
  const field =
    document.getElementById(fieldId) ??
    document.getElementById(`${fieldId}-error`)?.parentElement;
  if (!field) return;
  // jsdom has no scrollIntoView, and this must not break an app's tests.
  field.scrollIntoView?.({ behavior: "smooth", block: "center" });
  focusableIn(field)?.focus({ preventScroll: true });
};

/**
 * Shows one step at a time. A step stays mounted once it was shown, so that
 * chosen files, grid pages and the like survive going back and forth.
 */
const MultiStepField: React.FC<MultiStepFieldType> = ({
  fieldId: id,
  type,
  fields,
  nextText,
  backText,
  progressText,
  onStepChange,
  className,
  styles,
  classNames,
  disableDefaultStyling,
  ...rest
}) => {
  const watcher = useFormWatch();
  const { store, context } = watcher;
  const { controls, claim, submitButton } = useContext(StepsContext);
  const { unstyled, fields: themeFields } = useFormTheme();
  const cn = useClassNames({ type, classNames });

  const [{ currentId, visited }, setShown] = useState(NOTHING_SHOWN);
  // A new object looks for the first error and focuses its field.
  const [search, setSearch] = useState<{ inAllSteps?: boolean }>();

  const { values } = store.getState();
  const reads = new Set<string | undefined>();
  const all = asList(fields);
  const steps = all.filter((step) => {
    evaluateCondition(step.visibility, values, reads);
    return context.actions.shouldShowField(step);
  });
  reads.forEach((key) => watcher.watch("values", key));

  // If the current step gets hidden, the nearest one before it takes over.
  const position = all.findIndex((step) => step.fieldId === currentId);
  const index = Math.max(
    0,
    steps.filter((step) => all.indexOf(step) <= position).length - 1
  );
  const step: FormFieldType | undefined = steps[index];
  const stepId = step?.fieldId;
  const isLast = index >= steps.length - 1;

  const show = ({ fieldId }: FormFieldType) =>
    setShown((shown) => ({
      currentId: fieldId,
      visited: [...new Set([...shown.visited, fieldId])],
    }));
  // Kept by id, so that a step that appears before this one moves nothing.
  if (step && stepId !== currentId) show(step);

  const progressRef = useRef<HTMLParagraphElement>(null);
  const stepRef = useRef<HTMLDivElement>(null);
  const hasFocus = useRef(false);
  const goTo = (target: FormFieldType) => {
    hasFocus.current = true;
    show(target);
  };

  const latest = useRef({ steps, index, watcher });
  const cancelNext = useRef<() => void>(undefined);
  const wentBack = useRef(false);
  const next = async (wasLast: boolean) => {
    // A submit that the user left with "Back" must not move the step again.
    if (wasLast && wentBack.current) return null;
    cancelNext.current?.();
    let isCancelled = false;
    // Settles the promise at once: until then the form ignores other submits.
    const cancelled = new Promise<null>((resolve) => {
      cancelNext.current = () => {
        isCancelled = true;
        resolve(null);
      };
    });
    const run = async () => {
      const { isValid } = await checkValues(
        () => latest.current.watcher.store,
        () => {
          const { actions, formSchema } = latest.current.watcher.context;
          return actions.validateForm(formSchema, idsIn(step));
        },
        () => isCancelled
      );
      if (isCancelled) return null;
      const { steps, index } = latest.current;
      if (!isValid) setSearch({});
      else if (steps[index + 1]) {
        wentBack.current = false;
        goTo(steps[index + 1]);
      }
      return null;
    };
    return Promise.race([run(), cancelled]);
  };

  useLayoutEffect(() => {
    latest.current = { steps, index, watcher };
    controls.next = isLast ? undefined : next;
    controls.reveal = () => setSearch({ inAllSteps: true });
  });
  useLayoutEffect(() => {
    claim(true);
    return () => {
      claim(false);
      controls.next = controls.reveal = undefined;
    };
  }, [claim, controls]);
  // Leaving the step, by "Back" or otherwise, gives up a "Next" that is still
  // being validated.
  useLayoutEffect(() => () => cancelNext.current?.(), [stepId]);

  useEffect(() => {
    let { resets } = store;
    return store.subscribe(() => {
      if (store.resets === resets) return;
      resets = store.resets;
      cancelNext.current?.();
      setShown(NOTHING_SHOWN);
    });
  }, [store]);

  // Told once for each step shown and each change of the numbers.
  const report =
    stepId === undefined
      ? undefined
      : JSON.stringify([stepId, index + 1, steps.length]);
  const reported = useRef<string>(undefined);
  useEffect(() => {
    if (!report || reported.current === report) return;
    reported.current = report;
    if (typeof onStepChange === "function")
      onStepChange({
        stepId: stepId!,
        current: index + 1,
        total: steps.length,
      });
  }, [report]);

  const shownId = useRef(stepId);
  const lastSearch = useRef(search);
  useEffect(() => {
    const isNewStep = shownId.current !== stepId;
    shownId.current = stepId;
    if (search && search !== lastSearch.current) {
      lastSearch.current = search;
      const failed = Object.keys(store.getState().errors);
      const errorIn = (candidate: FormFieldType) =>
        idsIn(candidate).find((fieldId) => failed.includes(fieldId));
      const failing = (search.inAllSteps ? steps : [step]).find(errorIn);
      if (failing && failing !== step) {
        goTo(failing);
        setSearch({});
        return;
      }
      if (failing) return focusField(errorIn(failing)!);
    }
    // A step can also change without the user, who may be somewhere else.
    if (isNewStep && hasFocus.current)
      (progressRef.current ?? stepRef.current)?.focus();
  }, [stepId, search]);

  // The second click of a double click on "Next" hits the button that took its
  // place, which can be the one that submits.
  const clickedIn = useRef<string>(undefined);
  const ignoreDoubleClick = (event: React.MouseEvent) => {
    if (event.detail < 2) clickedIn.current = stepId;
    else if (clickedIn.current !== stepId) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  const texts: Record<string, unknown> = {
    current: index + 1,
    total: steps.length,
    label: typeof step?.label === "string" ? step.label : "",
  };
  const progress =
    step &&
    (typeof progressText === "string"
      ? progressText
      : "Step {{current}} of {{total}}"
    ).replace(/\{\{(current|total|label)\}\}/g, (_, name) => `${texts[name]}`);

  const hasLayout = !unstyled && !cn("stepNav");
  const button = { type, classNames, disableDefaultStyling };

  return (
    <div
      id={id}
      role="group"
      className={className}
      style={styles}
      {...elementProps(rest)}
      // The form is a live region, which would read out the whole new step.
      aria-live={(rest as React.AriaAttributes)["aria-live"] ?? "off"}
      onFocus={() => {
        hasFocus.current = true;
      }}
      onBlur={(event) => {
        hasFocus.current = event.currentTarget.contains(event.relatedTarget);
      }}
    >
      {progress && (
        <p ref={progressRef} tabIndex={-1} className={cn("stepProgress")}>
          {progress}
        </p>
      )}
      {steps
        .filter((other) => other === step || visited.includes(other.fieldId))
        .map((other) => (
          <div
            key={other.fieldId}
            ref={other === step ? stepRef : undefined}
            tabIndex={other === step && !progress ? -1 : undefined}
            hidden={other !== step}
          >
            <DynamicFormField {...other} />
          </div>
        ))}
      <div
        className={cn("stepNav")}
        style={
          hasLayout
            ? { display: "flex", alignItems: "center", gap: "1rem" }
            : undefined
        }
        onClickCapture={ignoreDoubleClick}
      >
        {index > 0 && (
          <Control
            control="button"
            styleSlot="button"
            // Themes style their buttons as slot `button` of the type `button`.
            field={{
              ...button,
              type: themeFields?.[type]?.button ? type : "button",
            }}
            defaultClass="form-element form-button form-button-secondary"
            style={hasLayout ? { width: "auto" } : undefined}
            type="button"
            onClick={() => {
              wentBack.current = true;
              goTo(steps[index - 1]);
            }}
          >
            {asNode(backText) || "Back"}
          </Control>
        )}
        {isLast ? (
          submitButton
        ) : (
          <Control
            control="button"
            styleSlot="submit"
            field={button}
            defaultClass="submit-button"
            type="submit"
          >
            {asNode(nextText) || "Next"}
          </Control>
        )}
      </div>
    </div>
  );
};

export default React.memo(MultiStepField);
