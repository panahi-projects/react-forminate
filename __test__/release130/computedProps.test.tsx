import { describe, expect, it } from "vitest";
import { byId, renderForm, text, type } from "../hotfix111/helpers";

const label = () => document.querySelector('label[for="x"]')!;
const longer = ({ values }: any) => String(values.a ?? "").length > 2;

// #18, #40
describe("computed description and labelClassName", () => {
  it.each<[string, (fn: any) => any]>([
    ["fn with dependsOn", (fn) => ({ fn, dependsOn: ["a"] })],
    ["fn", (fn) => ({ fn })],
    ["a function", (fn) => fn],
  ])("as %s", async (_, computed) => {
    await renderForm([
      text("a"),
      text("x", {
        description: computed((c: any) => (longer(c) ? "Long" : "")),
        labelClassName: computed((c: any) => (longer(c) ? "long" : "short")),
      }),
    ]);
    expect(byId("x-description")).toBeNull();
    expect(label()).toHaveClass("short");
    type("a", "abc");
    expect(byId("x")).toHaveAccessibleDescription("Long");
    expect(label()).toHaveClass("long");
    expect(label()).not.toHaveClass("short");
  });

  it("two levels deep", async () => {
    await renderForm([
      text("a"),
      {
        fieldId: "c",
        type: "container",
        as: "div",
        fields: [
          {
            fieldId: "g",
            type: "group",
            as: "div",
            label: "g",
            fields: [
              text("x", {
                description: ({ values }: any) => `Hi ${values.a ?? ""}`,
              }),
            ],
          },
        ],
      },
    ]);
    type("a", "Sara");
    expect(byId("x-description")).toHaveTextContent("Hi Sara");
  });
});
