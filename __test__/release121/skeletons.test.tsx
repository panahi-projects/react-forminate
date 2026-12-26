import { DynamicForm, registerField } from "@/index";
import { render } from "@testing-library/react";
import React from "react";
import { beforeAll, describe, expect, it } from "vitest";
import { schema, sleep } from "../hotfix111/helpers";

beforeAll(() => {
  // A type that never finishes loading.
  registerField("never", React.lazy(() => new Promise<any>(() => {})) as any);
});
const never = (rest: any = {}) => ({ fieldId: "n", type: "never", ...rest });
const show = async (fields: any[], skeleton?: any) => {
  const { container } = render(
    <DynamicForm formData={schema(fields, { options: { skeleton } })} />
  );
  // Before the type of the field, or of the group around it, has loaded.
  const first = container.querySelector(".skeleton-grid-container");
  await sleep(50);
  return {
    first,
    // The library's own skeleton holds invisible characters.
    text: container.textContent!.replace(/Submit|\u200c/g, ""),
    standard: !!container.querySelector(".skeleton-container"),
  };
};
const nested = (field: any) => ({
  fieldId: "c",
  type: "container",
  as: "div",
  fields: [
    { fieldId: "g", type: "group", as: "div", label: "g", fields: [field] },
  ],
});
const places: [string, (field: any) => any][] = [
  ["a top-level field", (field) => field],
  ["a field two levels deep", nested],
];

// #34
describe.each(places)("the skeleton of %s", (_, at) => {
  it.each([
    ["the form's", {}, { component: <i>form</i> }, "form", false],
    ["none, for visible: false", {}, { visible: false }, "", false],
    [
      "its own",
      { skeleton: <i>own</i> },
      { component: <i>form</i> },
      "own",
      false,
    ],
    ["none of its own", { showSkeletonLoading: false }, undefined, "", false],
    ["on again", { showSkeletonLoading: true }, { visible: false }, "", true],
    ["the standard one", {}, undefined, "", true],
  ])("is %s", async (_, own, form, text, standard) => {
    expect(await show([at(never(own))], form)).toMatchObject({
      text,
      standard,
    });
  });
});

it("a gridview has the skeleton of a grid", async () => {
  const { first } = await show([
    { fieldId: "x", type: "gridview", label: "x" },
  ]);
  expect(first).toBeTruthy();
  // The form says that its fields are loading; the shapes say nothing.
  expect(first!.closest('[aria-hidden="true"]')).toBeTruthy();
});
