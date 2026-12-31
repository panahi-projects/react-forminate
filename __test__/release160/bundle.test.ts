// @vitest-environment node
import path from "path";
import { build, type Rollup } from "vite";
import { expect, it } from "vitest";

/** What the bundler of an app makes of its imports from this package. */
const bundle = async (code: string) => {
  const { output } = (await build({
    configFile: false,
    logLevel: "silent",
    resolve: { alias: { "@": path.resolve("src") } },
    plugins: [
      {
        name: "app",
        resolveId: (id) => (id === "app" ? "\0app" : undefined),
        load: (id) =>
          id === "\0app"
            ? code.replace("react-forminate", path.resolve("src/index.ts"))
            : undefined,
      },
    ],
    build: {
      write: false,
      minify: false,
      rollupOptions: { input: "app", external: /^react(-dom)?(\/|$)/ },
    },
  })) as Rollup.RollupOutput;
  return output
    .map((part) => (part.type === "chunk" ? part.code : ""))
    .join("\n");
};
const PARTS = ["it takes too long", "outside of it", "can't be stored"];
const partsIn = (code: string) => PARTS.filter((part) => code.includes(part));

it("only an app that uses parseSchema loads the interpreter", async () => {
  const form = await bundle(
    'import { DynamicForm, useForm } from "react-forminate"; console.log(DynamicForm, useForm);'
  );
  expect(form).toContain("DynamicForm");
  expect(partsIn(form)).toEqual([]);

  const check = await bundle(
    'import { validateSchema } from "react-forminate"; console.log(validateSchema({}));'
  );
  expect(check).toContain("are not checked");
  expect(partsIn(check)).toEqual([]);

  // Finds them where they are.
  const fullCheck = await bundle(
    'import { parseSchema, validateSchema } from "react-forminate"; console.log(validateSchema({}, { parseSchema }));'
  );
  expect(partsIn(fullCheck)).toEqual(PARTS.slice(0, 2));
  const all = await bundle(
    'import { parseSchema, stringifySchema } from "react-forminate"; console.log(parseSchema, stringifySchema);'
  );
  expect(partsIn(all)).toEqual(PARTS);
  // Nothing in there runs a text.
  expect(all).not.toMatch(/\beval\b|\bnew Function\b|\bFunction\(/);
}, 60_000);
