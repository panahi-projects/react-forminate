import { SR_ONLY } from "@/components/DynamicForm/FormContent";
import { StepsContext } from "@/components/DynamicForm/SubmitButton";
import { useFormTheme } from "@/context/FormTheme";
import { useFormWatch } from "@/hooks/formStoreHooks";
import { useClassNames } from "@/hooks/useClassNames";
import { FormFieldType, StepperFieldType } from "@/types";
import { asList, asNode, pickProps } from "@/utils";
import { evaluateCondition } from "@/utils/conditionUtils";
import React, {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { elementProps } from "../withoutSchemaProps";

// The schema's own value if it is a known one, else the first of the list.
const oneOf = <T extends string>(value: unknown, known: T[]): T =>
  known.find((other) => other === value) ?? known[0];

const textOr = (value: unknown, fallback: string) =>
  typeof value === "string" ? value : fallback;

/**
 * Shows the steps of the form's multiStep field, which owns them: this field
 * only displays what that one tells, and asks it to open a step.
 *
 * Its stylesheet must not be imported here. It would end up in the main one,
 * which every form loads.
 */
const StepperField: React.FC<StepperFieldType> = ({
  fieldId: id,
  type,
  for: stepsId,
  orientation,
  variant,
  allow,
  doneText,
  errorText,
  lockedText,
  disabled,
  className,
  styles,
  classNames,
  disableDefaultStyling,
  ...rest
}) => {
  const watcher = useFormWatch();
  const failed = Object.keys(watcher.all("errors"));
  const { controls } = useContext(StepsContext);
  const { unstyled } = useFormTheme();
  const cn = useClassNames({ type, classNames, disableDefaultStyling });

  const [state, setState] = useState(controls.channel?.state);
  // Before the browser paints, whichever of the two fields comes first.
  useLayoutEffect(() => {
    const channel = (controls.channel ??= { listeners: new Set() });
    const update = () => setState(channel.state);
    update();
    channel.listeners.add(update);
    return () => {
      channel.listeners.delete(update);
    };
  }, [controls]);

  const currentRef = useRef<HTMLLIElement>(null);
  const currentId = state?.currentId;
  // A list that scrolls sideways follows the current step. scrollIntoView
  // would move the page as well.
  useEffect(() => {
    const item = currentRef.current;
    const list = item?.parentElement;
    if (!item || !list) return;
    const [inner, outer] = [item, list].map((e) => e.getBoundingClientRect());
    if (inner.left < outer.left) list.scrollLeft += inner.left - outer.left;
    else if (inner.right > outer.right)
      list.scrollLeft += inner.right - outer.right;
  }, [currentId]);

  if (!state || (stepsId !== undefined && stepsId !== state.id)) return null;

  const { values } = watcher.store.getState();
  const reads = new Set<string | undefined>();
  // The error of a field stays when the field gets hidden, but nobody sees it.
  const showsError = (field: FormFieldType): boolean => {
    evaluateCondition(field.visibility, values, reads);
    return (
      watcher.context.actions.shouldShowField(field) &&
      (failed.includes(field.fieldId) || asList(field.fields).some(showsError))
    );
  };
  const failedSteps = failed.length
    ? state.steps.filter(({ field }) => showsError(field))
    : [];
  reads.forEach((key) => watcher.watch("values", key));

  const look = oneOf(variant, ["numbers", "dots", "bar", "tabs"]);
  const opens = oneOf(allow, ["visited", "none", "any"]);
  const position = state.steps.findIndex(
    ({ field }) => field.fieldId === currentId
  );
  const ariaLabel = (rest as React.AriaAttributes)["aria-label"];

  return (
    <nav
      id={id}
      className={cn("stepper", "form-stepper", className)}
      style={styles}
      data-variant={look}
      data-orientation={
        look === "bar"
          ? "horizontal"
          : oneOf(orientation, ["horizontal", "vertical"])
      }
      {...elementProps(
        // These two are for fields with a value.
        pickProps(rest, (key) => !/^aria-(invalid|required)$/.test(key))
      )}
      aria-label={typeof ariaLabel === "string" ? ariaLabel : "Steps"}
      // The form is a live region, which would read out every change.
      aria-live={(rest as React.AriaAttributes)["aria-live"] ?? "off"}
    >
      <ol
        // Safari takes a list without markers for no list.
        role="list"
        className={cn("stepperList", "form-stepper-list")}
        // The steps are numbered already.
        style={unstyled ? undefined : { listStyle: "none" }}
      >
        {state.steps.map((step, i) => {
          const isCurrent = i === position;
          const hasError = failedSteps.includes(step);
          const isEnabled =
            !disabled &&
            step.isOpen &&
            (opens === "any" || step.isVisited || i < position);
          const words = [
            hasError
              ? textOr(errorText, "has errors")
              : step.isDone && textOr(doneText, "completed"),
            step.isLocked && textOr(lockedText, "locked"),
          ].filter(Boolean);
          const label = asNode(step.field.label) as React.ReactNode;
          const content = (
            <>
              <span
                className={cn("stepperMarker", "form-stepper-marker")}
                aria-hidden={label ? true : undefined}
              >
                {i + 1}
              </span>
              <span className={cn("stepperLabel", "form-stepper-label")}>
                {label}
              </span>
              {words.length > 0 && (
                <span style={SR_ONLY}>, {words.join(", ")}</span>
              )}
            </>
          );
          const part = {
            className: cn("stepperButton", "form-stepper-button"),
            "aria-current": isCurrent ? ("step" as const) : undefined,
          };
          return (
            <li
              key={step.field.fieldId}
              ref={isCurrent ? currentRef : undefined}
              className={cn("stepperItem", "form-stepper-item")}
              data-state={
                hasError
                  ? "error"
                  : step.isDone
                    ? "done"
                    : step.isVisited
                      ? "visited"
                      : "upcoming"
              }
              data-current={isCurrent || undefined}
              data-locked={step.isLocked || undefined}
            >
              {opens === "none" ? (
                <span {...part}>{content}</span>
              ) : (
                <button
                  {...part}
                  type="button"
                  // `disabled` would take the focus, and the reason with it.
                  aria-disabled={!isEnabled || undefined}
                  onClick={() => isEnabled && state.open(step.field.fieldId)}
                >
                  {content}
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
};

export default React.memo(StepperField);
