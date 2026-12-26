import { screen } from "@testing-library/react";
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { byId, json, renderForm, sleep, text } from "../hotfix111/helpers";

// As if the chunk could not be downloaded.
vi.mock("@/components/OptionsStatus/OptionsStatus", () => {
  throw new Error("Failed to fetch dynamically imported module");
});
afterEach(() => vi.unstubAllGlobals());

it("a form with a grid works without the text about its options", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => json([{ value: "a", label: "Apple" }]))
  );
  await renderForm([
    text("t"),
    ...["gridview", "select"].map((fieldType) => ({
      fieldId: fieldType,
      type: fieldType,
      label: fieldType,
      dynamicOptions: { endpoint: "/x", fetchOnInit: true },
    })),
  ]);
  await sleep(50);
  expect(byId("t")).toBeTruthy();
  expect(screen.getByRole("radio", { name: "Apple" })).toBeTruthy();
  expect(byId("select").querySelectorAll("option").length).toBeGreaterThan(1);
  expect(byId("gridview-status")).toBeNull();
});
