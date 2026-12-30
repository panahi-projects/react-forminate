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

it("stored functions cost an app nothing that doesn't use them", async () => {
  const form = await bundle(
    'import { DynamicForm, useForm } from "react-forminate"; console.log(DynamicForm, useForm);'
  );
  expect(form).toContain("DynamicForm");
  expect(partsIn(form)).toEqual([]);

  // Finds them where they are.
  const all = await bundle(
    'import { parseSchema, stringifySchema } from "react-forminate"; console.log(parseSchema, stringifySchema);'
  );
  expect(partsIn(all)).toEqual(PARTS);
  // Nothing in there runs a text.
  expect(all).not.toMatch(/\beval\b|\bnew Function\b|\bFunction\(/);
}, 60_000);
