import { checkValues } from "@/components/DynamicForm/checkValues";
import {
  StepsContext,
  StepsState,
} from "@/components/DynamicForm/SubmitButton";
import { DynamicFormField } from "@/components/DynamicFormField";
import { Control } from "@/components/StyledElements";
import { useFormTheme } from "@/context/FormTheme";
import { useFormWatch } from "@/hooks/formStoreHooks";
import { useClassNames } from "@/hooks/useClassNames";
import { FormFieldType, MultiStepFieldType } from "@/types";
import { allFields, asList, asNode, focusableIn, sameShape } from "@/utils";
import { evaluateCondition, resolveCondition } from "@/utils/conditionUtils";
import React, {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { elementProps } from "../withoutSchemaProps";

type Shown = {
  currentId?: string;
  visited: string[];
  /** The ones that passed a check on the way forward. */
  done: string[];
};

const NOTHING_SHOWN: Shown = { visited: [], done: [] };

const idsIn = (step: FormFieldType) =>
  allFields([step]).map((field) => field.fieldId);

// The lock means nothing to a step itself, least of all to a component in `as`.
const withoutLock = ({ stepLocked: _stepLocked, ...step }: any) =>
  step as FormFieldType;

const focusField = (fieldId: string) => {
  // A registered type may have no element with the id of the field.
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
  initialStep,
  lockedText,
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

  const [{ currentId, visited, done }, setShown] = useState(NOTHING_SHOWN);
  // A new object looks for the first error, in the steps with these ids or in
  // all of them, and focuses its field.
  const [search, setSearch] = useState<{ stepIds?: string[] }>();

  const { values } = store.getState();
  const reads = new Set<string | undefined>();
  const all = asList(fields);
  const steps = all.filter((step) => {
    evaluateCondition(step.visibility, values, reads);
    return context.actions.shouldShowField(step);
  });
  const isUnlocked = (step: FormFieldType) =>
    !resolveCondition(
      (step as { stepLocked?: unknown }).stepLocked,
      values,
      reads,
      // What can't be told must not let through what it should have stopped.
      true
    );
  const unlocked = steps.filter(isUnlocked);
  reads.forEach((key) => watcher.watch("values", key));

  // The steps up to one of them, the nearest one first.
  const upTo = (id?: string) => {
    const position = all.findIndex((step) => step.fieldId === id);
    return steps.filter((step) => all.indexOf(step) <= position).reverse();
  };
  const isOpen = (step: FormFieldType) => unlocked.includes(step);
  const findStep = (): FormFieldType | undefined => {
    const [nearest, ...others] = upTo(currentId ?? initialStep);
    // Who is on a step that gets locked stays there. If it gets hidden, the
    // nearest one before it takes over.
    if (nearest && (nearest.fieldId === currentId || isOpen(nearest)))
      return nearest;
    return (
      (currentId !== undefined && (others.find(isOpen) ?? nearest)) ||
      (unlocked[0] ?? steps[0])
    );
  };
  const step = findStep();
  const index = Math.max(0, steps.indexOf(step!));
  const stepId = step?.fieldId;

  // A lock no longer stops who has seen a step after it: it is passed over.
  const furthest = Math.max(
    ...all.map(({ fieldId }, i) => (visited.includes(fieldId) ? i : -1))
  );
  // The step on screen can be the gate too, if it gets locked.
  const gate = steps.findIndex(
    (step, i) => i >= index && !isOpen(step) && all.indexOf(step) >= furthest
  );
  const isHeld = gate >= 0;
  const reachable = steps.slice(index + 1, isHeld ? gate : undefined);
  const nextStep = reachable.find(isOpen);
  const previousStep = steps.slice(0, index).reverse().find(isOpen);
  const isBlocked = !nextStep && isHeld;
  // Not always the one with the highest number: that one can be locked.
  const isLast = !nextStep && !isBlocked;

  const show = ({ fieldId }: FormFieldType, checked: string[] = []) =>
    setShown((shown) => ({
      currentId: fieldId,
      visited: [...new Set([...shown.visited, fieldId])],
      done: [...new Set([...shown.done, ...checked])],
    }));
  // Kept by id, so that a step that appears before this one moves nothing.
  if (step && stepId !== currentId) show(step);

  const progressRef = useRef<HTMLParagraphElement>(null);
  const stepRef = useRef<HTMLDivElement>(null);
  const hasFocus = useRef(false);
  const focusStep = () => (progressRef.current ?? stepRef.current)?.focus();
  const goTo = (target: FormFieldType, checked?: string[]) => {
    hasFocus.current = true;
    show(target, checked);
  };
  const goBackTo = (target: FormFieldType) => {
    controls.backs = (controls.backs ?? 0) + 1;
    goTo(target);
  };

  const current = { steps, step, index, reachable, isOpen, nextStep, watcher };
  const latest = useRef(current);
  const cancelNext = useRef<() => void>(undefined);
  /** Without a target it goes to the next step that is not locked. */
  const next = (targetId?: string) => {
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
      let checked: FormFieldType[] = [];
      const targetIn = ({ reachable, isOpen, nextStep }: typeof current) =>
        targetId === undefined
          ? nextStep
          : reachable.find((step) => step.fieldId === targetId && isOpen(step));
      const { isValid } = await checkValues(
        () => latest.current.watcher.store,
        () => {
          const { step, reachable, isOpen, watcher } = latest.current;
          const { actions, formSchema } = watcher.context;
          const target = targetIn(latest.current);
          // A jump checks the steps that it passes too.
          checked = [
            step!,
            ...(target
              ? reachable.slice(0, reachable.indexOf(target)).filter(isOpen)
              : []),
          ];
          return actions.validateForm(formSchema, checked.flatMap(idsIn));
        },
        () => isCancelled
      );
      if (isCancelled) return null;
      const stepIds = checked.map((step) => step.fieldId);
      const target = targetIn(latest.current);
      if (!isValid) setSearch({ stepIds });
      else if (target) goTo(target, stepIds);
      return null;
    };
    return Promise.race([run(), cancelled]);
  };

  // What a stepper field asks for. It has to work in later renders too.
  const jumpingTo = useRef<string>(undefined);
  const open = (id: string) => {
    const { steps, step, index, reachable, isOpen } = latest.current;
    const target = steps.find((step) => step.fieldId === id);
    if (!target) return;
    if (target === step) focusStep();
    else if (!isOpen(target)) return;
    else if (steps.indexOf(target) < index) goBackTo(target);
    // Another click must not start a slow check again.
    else if (reachable.includes(target) && jumpingTo.current !== id) {
      jumpingTo.current = id;
      next(id).finally(() => {
        if (jumpingTo.current === id) jumpingTo.current = undefined;
      });
    }
  };

  useLayoutEffect(() => {
    latest.current = current;
    controls.next = isLast ? undefined : () => next();
    controls.isHeld = isHeld;
    controls.reveal = () => setSearch({});
    const state: StepsState = {
      id,
      currentId: stepId,
      steps: steps.map((step, i) => ({
        field: step,
        isDone: done.includes(step.fieldId),
        isVisited: visited.includes(step.fieldId),
        isLocked: !isOpen(step),
        isOpen: isOpen(step) && (i <= index || reachable.includes(step)),
      })),
      open,
    };
    const channel = (controls.channel ??= { listeners: new Set() });
    if (sameShape(channel.state, state)) return;
    channel.state = state;
    channel.listeners.forEach((listener) => listener());
  });
  useLayoutEffect(() => {
    claim(true);
    return () => {
      claim(false);
      controls.next = controls.reveal = controls.isHeld = undefined;
      const { channel } = controls;
      if (!channel) return;
      channel.state = undefined;
      channel.listeners.forEach((listener) => listener());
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
      const { stepIds } = search;
      // An error outranks a lock: this step may be the only one that can be
      // put right.
      const failing = steps
        .filter(({ fieldId }) => !stepIds || stepIds.includes(fieldId))
        .find(errorIn);
      if (failing && failing !== step) {
        // The ones that a jump had to check first have passed.
        goTo(failing, stepIds?.slice(0, stepIds.indexOf(failing.fieldId)));
        setSearch({ stepIds: [failing.fieldId] });
        return;
      }
      if (failing) return focusField(errorIn(failing)!);
    }
    // A step can also change without the user, who may be somewhere else.
    if (isNewStep && hasFocus.current) focusStep();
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
  const lockedId = `${id}-locked`;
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
            <DynamicFormField {...withoutLock(other)} />
          </div>
        ))}
      <div
        className={cn("stepNav")}
        style={
          hasLayout
            ? {
                display: "flex",
                // On a phone the text goes below the buttons.
                flexWrap: isBlocked ? "wrap" : undefined,
                alignItems: "center",
                gap: "1rem",
              }
            : undefined
        }
        onClickCapture={ignoreDoubleClick}
      >
        {previousStep && (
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
            onClick={() => goBackTo(previousStep)}
          >
            {asNode(backText) || "Back"}
          </Control>
        )}
        {isLast || index === steps.length - 1 ? (
          // It stays when its step gets locked, and with it the focus.
          isBlocked && submitButton ? (
            React.cloneElement(submitButton, { lockedId })
          ) : (
            submitButton
          )
        ) : (
          <Control
            control="button"
            styleSlot="submit"
            field={button}
            defaultClass="submit-button"
            type="submit"
            // Pressing it still checks the step.
            aria-disabled={isBlocked || undefined}
            aria-describedby={isBlocked ? lockedId : undefined}
          >
            {asNode(nextText) || "Next"}
          </Control>
        )}
        {all.some((step: any) => step.stepLocked !== undefined) && (
          // There before the text, which is announced only then.
          <span aria-live="polite" style={{ display: "contents" }}>
            {isBlocked && (
              <span id={lockedId} className={cn("stepLocked")}>
                {asNode(lockedText) ||
                  "You can't continue yet: a step is locked."}
              </span>
            )}
          </span>
        )}
      </div>
    </div>
  );
};

export default React.memo(MultiStepField);
