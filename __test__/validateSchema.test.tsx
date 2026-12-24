import { render } from "@testing-library/react";
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { validateSchema } from "@/index";

const { rendered } = vi.hoisted(() => ({ rendered: [] as any[] }));
// The example forms hand their schema over instead of rendering it.
vi.mock("@/index", async (original) => ({
  ...(await original<any>()),
  DynamicForm: ({ formData }: any) => {
    rendered.push(formData);
    return null;
  },
}));

const field = (rest: any = {}) => ({ fieldId: "a", type: "text", ...rest });
const issuesOf = (fields: any, rest: any = {}, options?: any) =>
  validateSchema({ formId: "f", fields, ...rest }, options).map(
    ({ severity, path }) => `${severity} ${path}`
  );
const messageOf = (fields: any, rest: any = {}) =>
  validateSchema({ formId: "f", fields, ...rest })[0]?.message;

describe("validateSchema: what it finds", () => {
  it.each<[string, unknown, string[]]>([
    ["null", null, ["error "]],
    ["a list", [], ["error "]],
    ["text", "{}", ["error "]],
    ["nothing in it", {}, ["error formId", "error fields"]],
  ])("a schema that is %s", (_, schema, expected) => {
    expect(
      validateSchema(schema).map(({ severity, path }) => `${severity} ${path}`)
    ).toEqual(expected);
  });

  const cases: [string, any, string[]][] = [
    ["fields that are no list", "text", ["error fields"]],
    ["a field that is no object", [null], ["error fields[0]"]],
    ["a field without a fieldId", [{ type: "text" }], ["fields[0].fieldId"]],
    ["a field without a type", [{ fieldId: "a" }], ["fields[0].type"]],
    [
      "a duplicate fieldId, nested too",
      [
        field(),
        { ...field({ fieldId: "g", type: "group" }), fields: [field()] },
      ],
      ["fields[1].fields[0].fieldId"],
    ],
    ["an unknown type", [field({ type: "texts" })], ["fields[0].type"]],
    [
      "a container without fields",
      [field({ type: "container", as: "div" })],
      ["fields[0].fields"],
    ],
    [
      "an unknown validation type",
      [field({ validation: [{ type: "emial" }] })],
      ["fields[0].validation[0]"],
    ],
    [
      "a rule that checks nothing",
      [field({ validation: [{ message: "No" }] })],
      ["fields[0].validation[0]"],
    ],
    [
      "a validation that is no list",
      [field({ validation: { type: "email" } })],
      ["fields[0].validation"],
    ],
    [
      "an invalid pattern",
      [field({ validation: [{ pattern: "[a-" }] })],
      ["fields[0].validation[0].pattern"],
    ],
    [
      "an invalid specialCharsPattern",
      [field({ validation: [{ type: "password", specialCharsPattern: "(" }] })],
      ["fields[0].validation[0].specialCharsPattern"],
    ],
    [
      "equalTo with a missing field",
      [field({ validation: [{ equalTo: "{{b}}" }] })],
      ["fields[0].validation[0].equalTo"],
    ],
    [
      "visibility with a missing field",
      [
        field({
          visibility: { dependsOn: "b", condition: "equals", value: 1 },
        }),
      ],
      ["fields[0].visibility.dependsOn"],
    ],
    [
      "visibility with an unknown condition",
      [
        field(),
        field({
          fieldId: "b",
          visibility: { dependsOn: "a", condition: "eq", value: 1 },
        }),
      ],
      ["fields[1].visibility.condition"],
    ],
    [
      "visibility that is incomplete",
      [field(), field({ fieldId: "b", visibility: { dependsOn: "a" } })],
      ["fields[1].visibility"],
    ],
    [
      "dynamicOptions with a missing dependency",
      [
        field({
          type: "select",
          dynamicOptions: { endpoint: "/x", dependsOn: ["b"] },
        }),
      ],
      ["fields[0].dynamicOptions.dependsOn"],
    ],
    [
      "options that are no list",
      [field({ type: "select", options: "a,b" })],
      ["fields[0].options"],
    ],
    [
      "an option that is no option",
      [field({ type: "radio", options: ["a", 1] })],
      ["fields[0].options[1]"],
    ],
    [
      "a function written as text",
      [field({ required: { fn: "values.b === 1" } })],
      ["fields[0].required.fn"],
    ],
    ...["group", "container", "spacer", "content"].map(
      (type): [string, any, string[]] => [
        `${type} as an iframe`,
        [field({ type, as: "iframe", fields: [] })],
        ["fields[0].as"],
      ]
    ),
    [
      "raw HTML",
      [
        field({
          type: "container",
          as: "div",
          dangerouslySetInnerHTML: {},
          itemsParentAttributes: { b: { dangerouslySetInnerHTML: {} } },
          fields: [field({ fieldId: "b" })],
        }),
      ],
      [
        "fields[0].dangerouslySetInnerHTML",
        "fields[0].itemsParentAttributes.b.dangerouslySetInnerHTML",
      ],
    ],
  ];
  it.each(cases)("%s", (_, fields, expected) => {
    expect(issuesOf(fields)).toEqual(
      expected.map((path) => (/^error/.test(path) ? path : `error ${path}`))
    );
  });

  it("a control replaced by another element", () => {
    const components = {
      input: "iframe",
      button: "x-button",
      select: {},
      radio: "input",
      checkbox: () => null,
      textarea: "textarea",
    };
    const theme = { components, mergeClassNames: "x" };
    expect(issuesOf([], { options: { theme } })).toEqual([
      "error options.theme.components.input",
      "error options.theme.components.button",
      "error options.theme.components.select",
      "error options.theme.mergeClassNames",
    ]);
  });

  it("objects where text is shown", () => {
    const options = [null, { value: 1, label: { a: 1 } }];
    expect(
      issuesOf([
        field({ label: { a: 1 }, description: [{ a: 1 }] }),
        field({ fieldId: "c", type: "content", content: { a: 1 } }),
        field({ fieldId: "r", type: "radio", options }),
      ])
    ).toEqual([
      "error fields[0].label",
      "error fields[0].description",
      "error fields[1].content",
      "error fields[2].options[0]",
      "error fields[2].options[1].label",
    ]);
  });

  it("attributes that could run or send something", () => {
    const attack = { onfocus: "x", formAction: "https://other.example" };
    const options = [{ value: 1, label: "1", ...attack }];
    expect(issuesOf([field({ type: "radio", options, ...attack })])).toEqual([
      "warning fields[0].options[0].onfocus",
      "warning fields[0].options[0].formAction",
      "warning fields[0].onfocus",
      "warning fields[0].formAction",
    ]);
  });

  it("ids and references that are not text", () => {
    const dynamicOptions = { endpoint: "/x/{{7}}", params: { q: ["7"] } };
    expect(
      issuesOf([
        { fieldId: 7, type: "password" },
        { fieldId: "s", type: "select", dynamicOptions },
      ])
    ).toEqual([
      "error fields[0].fieldId",
      "error fields[1].dynamicOptions.params.q",
      "warning fields[1].dynamicOptions.endpoint",
    ]);
  });

  it("an hr with something in it", () => {
    const as = "hr";
    expect(
      issuesOf([
        field({ type: "spacer", as }),
        field({ fieldId: "b", type: "content", as }),
        field({ fieldId: "c", type: "content", as, content: "x" }),
        field({ fieldId: "d", type: "container", as, fields: [] }),
      ])
    ).toEqual(["error fields[2].as", "error fields[3].as"]);
  });

  it("fields that contain themselves, or are nested without end", () => {
    const loop: any = field({ type: "group", fields: [] });
    loop.fields.push(loop, loop);
    expect(issuesOf([loop])).toContain("error fields[0].fields[0].fields");

    let deep: any = [];
    for (let i = 0; i < 20000; i++) deep = [{ type: "group", fields: deep }];
    expect(validateSchema({ formId: "f", fields: deep }).at(-1)).toBeDefined();
    expect(
      validateSchema({ formId: "f", fields: deep }).some(({ message }) =>
        /too deeply/.test(message)
      )
    ).toBe(true);
  });

  it.each([
    ["requried", "required"],
    ["lable", "label"],
    ["visiblity", "visibility"],
    ["requiredMesage", "requiredMessage"],
    ["classname", "className"],
    ["defaultValue", "_defaultValue"],
  ])("the misspelled property %s", (wrong, right) => {
    expect(issuesOf([field({ [wrong]: true })])).toEqual([
      `warning fields[0].${wrong}`,
    ]);
    expect(messageOf([field({ [wrong]: true })])).toContain(`"${right}"`);
  });

  it("misspelled properties of the form, a rule and dynamicOptions", () => {
    const select = field({
      type: "select",
      validation: [{ type: "length", minLenght: 2 }],
      dynamicOptions: { endpoint: "/x", fetchOnint: true },
    });
    expect(
      issuesOf([select], { baseURl: "/", options: { layuot: {} } })
    ).toEqual([
      "warning baseURl",
      "warning options.layuot",
      "warning fields[0].dynamicOptions.fetchOnint",
      "warning fields[0].validation[0].minLenght",
    ]);
  });

  it("suggests the field type that was meant", () => {
    expect(messageOf([field({ type: "multiselect" })])).toContain(
      '"multiSelect"'
    );
  });

  it.each([
    ["https://other.example/x", undefined, 1],
    ["//other.example/x", undefined, 1],
    ["/\\other.example/x", undefined, 1],
    ["{{a}}/x", undefined, 1],
    ["/x", "https://other.example", 1],
    ["/x/{{a}}", undefined, 0],
    ["x", "/api", 0],
  ])("the endpoint %s with the baseUrl %s", (endpoint, baseUrl, count) => {
    const fields = [
      field(),
      { fieldId: "s", type: "select", dynamicOptions: { endpoint } },
    ];
    expect(issuesOf(fields, { baseUrl })).toEqual(
      Array(count).fill("warning fields[1].dynamicOptions.endpoint")
    );
  });

  it("a password that a request asks for", () => {
    const dynamicOptions = { endpoint: "/x/{{p}}", params: { q: "p" } };
    expect(
      issuesOf([
        { fieldId: "p", type: "password" },
        { fieldId: "s", type: "select", dynamicOptions },
      ])
    ).toEqual([
      "warning fields[1].dynamicOptions.params.q",
      "warning fields[1].dynamicOptions.endpoint",
    ]);
  });

  // Warnings only: such a form renders and works, without what they name.
  it("styles written as text", () => {
    const style = "color: red";
    const options = {
      submit: { styles: style, containerStyles: style },
      layout: { layoutType: "grid", layoutConfig: style },
    };
    expect(
      issuesOf(
        [
          field({ style, styles: { color: "red" }, labelStyles: [style] }),
          field({
            fieldId: "r",
            type: "radio",
            options: [{ value: 1, label: "1", style }],
            itemsStyles: () => ({}),
          }),
          field({
            fieldId: "c",
            type: "container",
            as: "div",
            itemsParentAttributes: { t: { style } },
            fields: [field({ fieldId: "t", styles: false })],
          }),
        ],
        { options }
      )
    ).toEqual([
      "warning options.submit.styles",
      "warning options.submit.containerStyles",
      "warning options.layout.layoutConfig",
      "warning fields[0].style",
      "warning fields[0].labelStyles",
      "warning fields[1].options[0].style",
      "warning fields[1].itemsStyles",
      "warning fields[2].itemsParentAttributes.t.style",
    ]);
  });

  it("properties that never did anything", () => {
    const upload = {
      uploadUrl: "/up",
      uploadHeaders: "x",
      uploadMethod: "PUT",
      presignedUrlFn: "x",
      renameFile: true,
      storeLocally: true,
    };
    expect(
      issuesOf([
        field({ type: "file", storageFormat: "remoteUrl", ...upload }),
        field({
          fieldId: "g",
          type: "gridview",
          label: { fn: () => "G", isAsync: true },
          dynamicOptions: { endpoint: "/x", pagination: { metadataPath: "m" } },
        }),
        field({
          fieldId: "ok",
          type: "file",
          storageFormat: "base64",
          renameFile: false,
          label: { fn: () => "ok", isAsync: false },
        }),
      ])
    ).toEqual([
      ...Object.keys(upload).map((name) => `warning fields[0].${name}`),
      "warning fields[0].storageFormat",
      "warning fields[1].dynamicOptions.pagination.metadataPath",
      "warning fields[1].label.isAsync",
    ]);
  });
});

describe("validateSchema: what it accepts", () => {
  it("types and rules named in customTypes, with properties of their own", () => {
    const fields = [
      field({ fieldId: "u", type: "rating", styles: "big", uploadUrl: "/" }),
      field({ type: "rating", lables: ["bad", "good"], options: { half: 1 } }),
      field({ fieldId: "b", validation: [{ type: "iban", patern: "DE" }] }),
    ];
    expect(issuesOf(fields)).not.toEqual([]);
    expect(issuesOf(fields, {}, { customTypes: ["rating", "iban"] })).toEqual(
      []
    );
  });

  it("computed properties, components and custom attributes", () => {
    const Card = () => null;
    expect(
      issuesOf([
        field({
          label: () => "A",
          validation: () => [],
          "data-x": 1,
          "aria-label": "a",
          title: "t",
        }),
        field({ fieldId: "s", type: "select", options: () => [] }),
        field({
          fieldId: "t",
          type: "select",
          options: { fn: () => [], dependsOn: ["a"] },
        }),
        ...[Card, React.memo(Card), React.forwardRef(Card)].map((as, i) =>
          field({
            fieldId: `c${i}`,
            type: "container",
            as,
            headr: 1,
            fields: [],
          })
        ),
      ])
    ).toEqual([]);
  });

  it("never throws, whatever the schema holds", () => {
    const junk = [null, undefined, 0, "", "x", [], [null], {}, { fn: 1 }, true];
    const keys =
      "fieldId type as options validation visibility dynamicOptions fields itemsParentAttributes".split(
        " "
      );
    const types = ["text", "select", "group", "container", "content"];
    for (const value of junk) {
      expect(() => validateSchema(value)).not.toThrow();
      for (const key of ["formId", "fields", "options", "baseUrl"])
        expect(() =>
          validateSchema({
            fields: [
              {
                fieldId: "s",
                type: "select",
                dynamicOptions: { endpoint: "/" },
              },
            ],
            [key]: value,
          })
        ).not.toThrow();
      for (const type of types)
        for (const key of keys)
          expect(() => issuesOf([{ type, [key]: value }])).not.toThrow();
      for (const key of ["endpoint", "params", "pagination", "dependsOn"])
        expect(() =>
          issuesOf([{ type: "select", dynamicOptions: { [key]: value } }])
        ).not.toThrow();
    }
  });
});

describe("validateSchema: never throws", () => {
  const thrower = new Proxy({} as any, {
    get: () => {
      throw { toString: 1 };
    },
    ownKeys: () => {
      throw new Error("no keys");
    },
  });
  const loop: any = { type: "group" };
  loop.fields = [loop];
  loop.dependsOn = loop;

  it.each<[string, any]>([
    ["a proxy that throws", thrower],
    ["a proxy as field", { formId: "f", fields: [thrower] }],
    ["a loop", loop],
  ])("%s", (_, schema) => {
    expect(validateSchema(schema)).not.toEqual([]);
  });

  it.each([null, 1, { customTypes: null }, { customTypes: [{ toString: 1 }] }])(
    "with the options %j",
    (options: any) => {
      expect(validateSchema({ formId: "f", fields: [] }, options)).toEqual([]);
    }
  );

  it("for thousands of damaged schemas", () => {
    // A fixed seed, so that a failure can be repeated.
    let seed = 42;
    const random = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };
    const bad = { toString: 1, valueOf: 1 };
    const template = () => ({
      formId: "f",
      baseUrl: "/api",
      options: {
        submit: { text: "Go" },
        theme: { components: { input: "input" }, classNames: { input: "x" } },
      },
      fields: [
        {
          fieldId: "p",
          type: "password",
          label: "P",
          validation: [{ type: "length", minLength: 2, pattern: "a" }],
        },
        {
          fieldId: "s",
          type: "select",
          options: [{ value: 1, label: "1" }, "2"],
          visibility: { dependsOn: "p", condition: "equals", value: 1 },
          dynamicOptions: {
            endpoint: "/x/{{p}}",
            params: { q: "p" },
            dependsOn: ["p"],
            pagination: { limit: 1 },
          },
        },
        {
          fieldId: "c",
          type: "container",
          as: "div",
          itemsParentAttributes: { t: { colSpan: 2 } },
          fields: [
            {
              fieldId: "t",
              type: "text",
              validation: [{ type: "equalTo", equalTo: "{{p}}" }],
            },
          ],
        },
      ],
    });
    for (let run = 0; run < 5000; run++) {
      const damaged: any = template();
      for (let hits = 0; hits <= random(3); hits++) {
        let node = damaged;
        for (;;) {
          const keys = Object.keys(node);
          const key = keys[random(keys.length)];
          const child = node[key];
          const goOn =
            child &&
            child !== thrower &&
            typeof child === "object" &&
            random(4);
          if (goOn && Object.keys(child).length) {
            node = child;
            continue;
          }
          const junk = [
            bad,
            [bad],
            { fn: bad },
            { a: bad },
            damaged,
            node,
            thrower,
            Object.create(null),
            null,
            undefined,
            NaN,
            10n,
            Symbol("s"),
            "",
            "__proto__",
            "(",
            () => bad,
            [[[]]],
          ];
          node[key] = junk[random(junk.length)];
          break;
        }
        if (damaged.fields === thrower) break;
      }
      expect(() => validateSchema(damaged)).not.toThrow();
    }
  });
});

describe("validateSchema: the examples of this repository", () => {
  it("finds nothing in the playground, the benchmark and the stories", async () => {
    const modules = import.meta.glob([
      "../playground/src/demos/*.tsx",
      "!../playground/src/demos/styling.tsx", // iframes of the schema below
      "../benchmark/src/forms/*/forminate.tsx",
      "../src/components/DynamicForm/__docs__/*Example.tsx",
    ]);
    for (const load of Object.values(modules)) {
      for (const Example of Object.values<any>((await load()) as object))
        render(
          Example.render ? Example.render() : <Example onSubmit={() => {}} />
        );
    }
    const { schema } = await import("../playground/src/styling/schema");
    rendered.push(schema);
    expect(rendered.length).toBeGreaterThan(18);
    const found = rendered.flatMap((formData) =>
      validateSchema(formData).map((issue) => ({
        form: formData.formId,
        ...issue,
      }))
    );
    expect(found).toEqual([]);
  });
});
