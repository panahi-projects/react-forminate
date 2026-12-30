import { useFormActions } from "@/hooks";
import { act, fireEvent, waitFor } from "@testing-library/react";
import { byId } from "../hotfix111/helpers";
import { showSteps } from "../release140/steps";

/** A condition that holds until `dependsOn` has the value. */
export const lockedUnless = (dependsOn: string, value = "yes") => ({
  not: { dependsOn, condition: "equals", value },
});

let resetForm = () => {};
const Reset = () => {
  resetForm = useFormActions().resetForm;
  return null;
};
/** A field that makes `reset` work. */
export const resetField = {
  fieldId: "reset",
  type: "container",
  as: Reset,
  fields: [],
};
export const reset = () => act(async () => resetForm());

export const stepper = (rest: any = {}) => ({
  fieldId: "nav",
  type: "stepper",
  ...rest,
});

export const showStepper = async (
  steps: any[],
  { nav = {}, before = [], ...options }: any = {},
  props?: any
) => {
  const view = await showSteps(
    steps,
    { ...options, before: [stepper(nav), ...before] },
    props
  );
  await waitFor(() => {
    if (!byId("nav")) throw new Error("not loaded");
  });
  return view;
};

export const items = () =>
  [...byId("nav").querySelectorAll("li")] as HTMLElement[];

/** Such as ["done", "visited current", "upcoming locked"]. */
export const states = () =>
  items().map(({ dataset }) =>
    [dataset.state, dataset.current && "current", dataset.locked && "locked"]
      .filter(Boolean)
      .join(" ")
  );

export const stepButton = (position: number) =>
  items()[position - 1].querySelector("button") as HTMLButtonElement;
/** For each step whether a click on it does something. */
export const enabled = () =>
  items().map(
    (_, i) => stepButton(i + 1).getAttribute("aria-disabled") !== "true"
  );
export const openStep = (position: number) =>
  act(async () => {
    fireEvent.click(stepButton(position));
  });
