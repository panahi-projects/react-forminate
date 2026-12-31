import { cleanup, fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { byId, text } from "../hotfix111/helpers";
import { button, click, eventForm, server, settle } from "./eventHelpers";

// As if the chunk could not be downloaded.
vi.mock("@/eventActions", () => {
  throw new Error("Failed to fetch dynamically imported module");
});

let error: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  error = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("a form whose actions can't be loaded says so and goes on", async () => {
  const sent = server();
  const onCustomChange = vi.fn();
  const { submit, container } = await eventForm([
    text("a", { events: { onCustomChange } }),
    button({ request: { endpoint: "/api/a" } }),
  ]);
  await click();
  expect(sent).toHaveLength(0);
  expect(container).toHaveTextContent("The request failed. Please try again.");
  expect(error.mock.calls[0][0]).toBe("react-forminate:");
  fireEvent.change(byId("a"), { target: { value: "1" } });
  await settle();
  expect(onCustomChange).toHaveBeenCalledTimes(1);
  expect((await submit()).values.a).toBe("1");
});
