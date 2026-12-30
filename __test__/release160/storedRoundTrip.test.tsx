import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { parseSchema, stringifySchema, validateSchema } from "@/index";
import { markerOf } from "@/storedFunctions/bindMarkers";
import { compile } from "@/storedFunctions/compile";
import { forEachPlace, Place } from "@/storedFunctions/places";
import { allFields, isComponent } from "@/utils";

const { rendered } = vi.hoisted(() => ({ rendered: [] as any[] }));
// The example forms hand their schema over instead of rendering it.
vi.mock("@/index", async (original) => ({
  ...(await original<any>()),
  DynamicForm: ({ formData }: any) => {
    rendered.push(formData);
    return null;
  },
}));
const { DynamicForm } = await vi.importActual<any>("@/index");

/** The functions, elements and components of a schema, by their path. */
const partsOf = (schema: any) => {
  const parts: Record<string, Place & { value: any }> = {};
  forEachPlace(schema, (place) => {
    const value = place.holder[place.key];
    if (isComponent(value)) parts[place.path] = { ...place, value };
  });
  return parts;
};

/** What an app would have to hand in, as it can't be stored. */
const hostOf = (schema: any) => {
  const host: Record<string, unknown> = {};
  for (const [path, { value, gets }] of Object.entries(partsOf(schema))) {
    if (markerOf(value)?.$fn) continue; // was stored already
    try {
      if (!gets) throw new Error();
      compile(String(value));
    } catch {
      host[path] = value;
    }
  }
  return host;
};

const load = async () => {
  const modules = import.meta.glob([
    "../../playground/src/demos/*.tsx",
    "!../../playground/src/demos/styling.tsx", // iframes of the schema below
    "../../src/components/DynamicForm/__docs__/*Example.tsx",
    "../../src/components/DynamicForm/__docs__/*.stories.tsx",
  ]);
  for (const module of Object.values(modules))
    for (const Example of Object.values<any>((await module()) as object))
      if (Example.args?.formData) rendered.push(Example.args.formData);
      else if (Example.render) render(Example.render());
      else if (typeof Example === "function")
        render(<Example onSubmit={() => {}} />);
  const { schema } = await import("../../playground/src/styling/schema");
  cleanup();
  return [...rendered, schema];
};

const VALUES = ["", "x", "Someone 12345", "Dr", "DE", 0, 21, ["a"], null];

/** What a function gives for each value, functions in the results included. */
const outcomes = (func: any, gets: Place["gets"], ids: string[]): unknown[] =>
  VALUES.map((value) => {
    const values = Object.fromEntries(ids.map((id) => [id, value]));
    const item = { id: value, name: value, code: value, price: value };
    const args = {
      context: [{ values, fieldId: ids[0] }],
      value: [value, values],
      values: [values],
      response: [[item, item]],
    }[gets!];
    try {
      return JSON.stringify(func(...args), (key, part) =>
        typeof part === "function"
          ? outcomes(part, key === "custom" ? "value" : "values", ids)
          : part
      );
    } catch {
      return "fails";
    }
  });

describe("a schema that was stored", () => {
  it("works like the original, for every example of this repository", async () => {
    const schemas = await load();
    expect(schemas.length).toBeGreaterThan(20);

    let functions = 0;
    let handedIn = 0;
    for (const schema of schemas) {
      const host = hostOf(schema);
      const text = stringifySchema(schema, { host });
      functions += text.match(/"\$fn"/g)?.length ?? 0;
      handedIn += Object.keys(host).length;
      const stored = parseSchema(text, { host });

      expect(
        validateSchema(JSON.parse(text), { parseSchema }),
        schema.formId
      ).toEqual([]);
      // Everything but the functions, and where they are.
      expect(stringifySchema(stored, { host })).toBe(text);
      const ids = allFields(schema.fields).map(({ fieldId }) => fieldId);
      const parts = partsOf(schema);
      const storedParts = partsOf(stored);
      expect(Object.keys(storedParts)).toEqual(Object.keys(parts));
      for (const [path, { value, gets }] of Object.entries(parts))
        if (path in host) expect(storedParts[path].value).toBe(value);
        else
          expect(outcomes(storedParts[path].value, gets, ids), path).toEqual(
            outcomes(value, gets, ids)
          );
    }
    expect(functions).toBeGreaterThan(10);
    expect(handedIn).toBeGreaterThan(5);
  });

  it("computes again when what it depends on changes", async () => {
    const schema: any = parseSchema(
      stringifySchema({
        formId: "f",
        fields: [
          { fieldId: "title", type: "text", label: "Title" },
          {
            fieldId: "name",
            type: "text",
            label: {
              fn: ({ values }: any) => `${values.title || "Your"}'s name`,
              dependsOn: "title",
            },
            visibility: {
              fn: ({ values: { title } }: any) => title !== "none",
              dependsOn: ["title"],
            },
            validation: {
              fn: ({ values }: any) =>
                values.title === "Dr"
                  ? [
                      {
                        custom: (value: string) => value.length > 3,
                        message: "Too short",
                      },
                    ]
                  : [],
              dependsOn: "title",
            } as any,
          },
        ],
      } as any)
    );
    render(<DynamicForm formData={schema} onSubmit={() => {}} />);
    await screen.findByText("Your's name");
    const change = (id: string, value: string) => {
      const input = document.getElementById(id)!;
      fireEvent.focus(input);
      fireEvent.change(input, { target: { value } });
      fireEvent.blur(input);
    };
    change("title", "Dr");
    await screen.findByText("Dr's name");
    change("name", "ab");
    await screen.findByText("Too short");
    change("name", "abcd");
    await waitFor(() => expect(screen.queryByText("Too short")).toBeNull());
    change("title", "none");
    await waitFor(() => expect(document.getElementById("name")).toBeNull());
  });
});
