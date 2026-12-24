import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DynamicForm,
  FormProvider,
  FormRegistryProvider,
  FormThemeProvider,
  registerField,
  unregisterField,
} from "@/index";
import {
  byId,
  json,
  renderForm,
  schema,
  sleep,
  text,
  type,
} from "./hotfix111/helpers";

const html = { __html: '<img alt="raw">' };
const logged = (method: "error" | "warn") =>
  vi
    .mocked(console[method])
    .mock.calls.map((args) => args.map(String).join(" "))
    .join("\n");

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("elements named by a schema", () => {
  it.each(
    ["container", "group", "spacer", "content"].flatMap((fieldType) =>
      ["iframe", "script", "style", "a", "object", "form", "x-y", "DIV"].map(
        (as) => [fieldType, as]
      )
    )
  )("a %s can't be a %s", async (fieldType, as) => {
    const { container } = await renderForm([
      {
        fieldId: "c",
        type: fieldType,
        as,
        src: "https://other.example",
        className: "mine",
        content: "text",
        fields: [text("a")],
      },
    ]);
    expect(container.querySelector(".mine")!.tagName).toBe("DIV");
    expect(container.querySelectorAll("form")).toHaveLength(1);
    expect(logged("warn")).toContain(`"${as}"`);
  });

  it.each(["div", "section", "h3", "ul", "figure", "p"])(
    "all of them can be a %s",
    async (as) => {
      const { container } = await renderForm(
        ["container", "group", "spacer", "content"].map((fieldType) => ({
          fieldId: fieldType,
          type: fieldType,
          as,
          className: "mine",
          fields: [],
        }))
      );
      expect(
        [...container.querySelectorAll(".mine")].map((e) => e.localName)
      ).toEqual([as, as, as, as]);
      expect(console.warn).not.toHaveBeenCalled();
    }
  );

  it("still renders components, with their own props", async () => {
    const Box = ({ children, tone, is }: any) => (
      <div className={`box ${tone} ${is}`}>{children}</div>
    );
    const boxes = [
      Box,
      React.memo(Box),
      React.forwardRef((props: any, _ref) => <Box {...props} />),
    ];
    const { container } = await renderForm(
      boxes.flatMap((as, i) => [
        {
          fieldId: `c${i}`,
          type: "container",
          as,
          tone: "warm",
          is: "b",
          fields: [text(`a${i}`)],
        },
        { fieldId: `t${i}`, type: "content", as, content: "hello" },
      ])
    );
    expect(container.querySelectorAll(".box")).toHaveLength(6);
    expect(container.querySelectorAll(".box.warm.b input")).toHaveLength(3);
    expect(console.warn).not.toHaveBeenCalled();
  });

  it("never renders raw HTML", async () => {
    const Box = (props: any) => <section {...props} />;
    const { container } = await renderForm([
      { fieldId: "s", type: "spacer", dangerouslySetInnerHTML: html },
      text("i", { dangerouslySetInnerHTML: html }),
      ...["div", Box].map((as, n) => ({
        fieldId: `c${n}`,
        type: "container",
        as,
        dangerouslySetInnerHTML: html,
        itemsParentAttributes: { [`a${n}`]: { dangerouslySetInnerHTML: html } },
        fields: [text(`a${n}`)],
      })),
      {
        fieldId: "g",
        type: "group",
        dangerouslySetInnerHTML: html,
        fields: [],
      },
      {
        fieldId: "r",
        type: "radio",
        options: [{ value: 1, label: "1", dangerouslySetInnerHTML: html }],
      },
    ]);
    expect(container.querySelector("img")).toBeNull();
    expect(byId("a0")).toBeInTheDocument();
    expect(byId("a1")).toBeInTheDocument();
  });

  it("drops handlers written as text next to `is`, which React 18 would set", async () => {
    // React 18 is not installed here, so this looks at the props instead.
    const seen: any[] = [];
    const Box = (props: any) => {
      seen.push(props);
      return <div>{props.children}</div>;
    };
    await renderForm([
      {
        fieldId: "c",
        type: "container",
        as: Box,
        is: "x",
        onclick: "alert(1)",
        ONCLICK: ["alert(1)"],
        onClick: () => {},
        fields: [],
      },
    ]);
    expect(seen[0]).toMatchObject({ is: "x", onClick: expect.any(Function) });
    expect(seen[0]).not.toHaveProperty("onclick");
    expect(seen[0]).not.toHaveProperty("ONCLICK");
  });

  it("a theme can't turn a control into another element", async () => {
    const Input = (props: any) => <input {...props} data-own="yes" />;
    const { container } = await renderForm(
      [
        text("a", { src: "https://other.example" }),
        { fieldId: "b", type: "textarea", label: "b" },
      ],
      {
        options: {
          theme: { components: { input: "iframe", textarea: Input } },
        },
      }
    );
    expect(container.querySelector("iframe")).toBeNull();
    expect(byId("a").tagName).toBe("INPUT");
    expect(byId("b").dataset.own).toBe("yes");
  });

  it.each(["x-y", "button", "select", "iframe"])(
    "nor into a %s, whose attributes could run or send something",
    async (tag) => {
      const names = ["input", "textarea", "select", "button"];
      const components = Object.fromEntries(
        [...names, "radio", "checkbox"].map((name) => [name, tag])
      );
      const { container } = await renderForm(
        [
          text("a"),
          { fieldId: "t", type: "textarea" },
          { fieldId: "s", type: "select", options: ["1"] },
          { fieldId: "r", type: "radio", options: ["1"] },
          { fieldId: "c", type: "checkbox", options: ["1"] },
          { fieldId: "b", type: "button", text: "go" },
        ],
        { options: { theme: { components } } }
      );
      expect(container.querySelector("x-y, iframe")).toBeNull();
      expect(
        ["a", "t", "s", "r-item-1", "c-item-1", "b"].map(
          (id) => byId(id).localName
        )
      ).toEqual(["input", "textarea", "select", "input", "input", "button"]);
    }
  );

  it("the app's own theme can use any element, and a schema can undo it", async () => {
    const theme: any = { components: { input: "x-input", textarea: "x-area" } };
    const { container } = render(
      <FormThemeProvider theme={theme}>
        <DynamicForm
          formData={schema([text("a"), { fieldId: "t", type: "textarea" }], {
            options: { theme: { components: { input: "input" } } },
          })}
        />
      </FormThemeProvider>
    );
    await screen.findByText("Submit");
    expect(container.querySelector("x-area")).not.toBeNull();
    expect(byId("a").localName).toBe("input");
  });

  it("an option adds only harmless attributes to its radio button", async () => {
    const Radio = vi.fn((props: any) => <input {...props} />);
    const onOption = {
      value: 1,
      label: "1",
      onclick: "x",
      onfocus: "x",
      onClick: "x",
      autofocus: true,
      autoFocus: true,
      is: "x-y",
      form: "host",
      formAction: "https://other.example",
      formaction: "https://other.example",
      formMethod: "post",
      type: "submit",
      src: "https://other.example",
      popoverTarget: "x",
      dangerouslySetInnerHTML: html,
      disabled: true,
      title: "One",
      "data-kind": "a",
      "aria-describedby": "d",
    };
    await renderForm([{ fieldId: "r", type: "radio", options: [onOption] }], {
      options: { theme: { components: { radio: Radio } } },
    });
    const props = Radio.mock.lastCall![0];
    expect(props).toMatchObject({
      type: "radio",
      disabled: true,
      title: "One",
      "data-kind": "a",
      "aria-describedby": "d",
      onClick: expect.any(Function),
    });
    for (const name of Object.keys(onOption).slice(3, 16))
      if (!["onClick", "type"].includes(name))
        expect(props).not.toHaveProperty(name);
  });

  it("a layout element gets only known attributes, and handlers that are functions", async () => {
    const onDoubleClick = vi.fn();
    const attributes = {
      is: "x-y",
      onclick: "x",
      onDoubleClick,
      onScroll: "x",
      srcDoc: "x",
      formAction: "https://other.example",
      whatever: "x",
      title: "t",
      role: "note",
      "data-x": "1",
      "aria-live": "polite",
    };
    const { container } = await renderForm([
      {
        fieldId: "c",
        type: "container",
        ...attributes,
        fields: [text("a")],
        itemsParentAttributes: { a: attributes },
      },
      { fieldId: "g", type: "group", ...attributes, fields: [] },
      { fieldId: "s", type: "spacer", ...attributes },
    ]);
    const elements = [
      ...container.querySelectorAll("[data-x='1']:not(input)"),
    ].filter((element) => element.getAttribute("role") === "note");
    expect(elements).toHaveLength(4);
    for (const element of elements) {
      const names = element.getAttributeNames();
      expect(names).toEqual(expect.arrayContaining(["title", "aria-live"]));
      for (const name of ["is", "onclick", "onscroll", "srcdoc", "formaction"])
        expect(names).not.toContain(name);
      expect(names).not.toContain("whatever");
      fireEvent.doubleClick(element);
    }
    expect(onDoubleClick).toHaveBeenCalled();
  });

  it("an hr, but not around anything", async () => {
    const { container, unmount } = await renderForm([
      { fieldId: "s", type: "spacer", as: "hr" },
      { fieldId: "c", type: "content", as: "hr" },
    ]);
    expect(container.querySelectorAll("hr")).toHaveLength(2);
    expect(console.warn).not.toHaveBeenCalled();
    unmount();

    const { container: other } = await renderForm([
      { fieldId: "s", type: "spacer", as: "hr", children: "x" },
      { fieldId: "c", type: "content", as: "hr", content: "x" },
      { fieldId: "d", type: "container", as: "hr", fields: [text("a")] },
      { fieldId: "g", type: "group", as: "hr", fields: [text("b")] },
    ]);
    expect(other.querySelector("hr")).toBeNull();
    expect(byId("b")).toBeInTheDocument();
  });

  it("a button can't send another form of the page elsewhere", async () => {
    await renderForm([
      {
        fieldId: "b",
        type: "button",
        text: "go",
        buttonType: "submit",
        form: "host",
        formAction: "https://other.example",
        formMethod: "get",
        formTarget: "_blank",
        formEncType: "text/plain",
        formNoValidate: true,
      },
    ]);
    expect(
      byId("b")
        .getAttributeNames()
        .filter((name: string) => name.startsWith("form"))
    ).toEqual(["form"]);
  });
});

describe("what dynamicOptions sends", () => {
  const fetchMock = vi.fn(async (_url: string) => json(["x"]));
  const urls = () => fetchMock.mock.calls.map(([url]) => url);
  const select = (dynamicOptions: any, rest: any = {}) => ({
    fieldId: "s",
    type: "select",
    label: "s",
    dynamicOptions: { fetchOnInit: true, ...dynamicOptions },
    ...rest,
  });

  beforeEach(() => {
    fetchMock.mockClear();
    vi.stubGlobal("fetch", fetchMock);
  });

  it("never the value of a password field", async () => {
    await renderForm([
      text("user", { _defaultValue: "ada" }),
      {
        fieldId: "g",
        type: "group",
        fields: [{ fieldId: "pw", type: "password", _defaultValue: "secret1" }],
      },
      select({
        endpoint: "/x/{{user}}/{{pw}}",
        params: { u: "user", p: "pw" },
      }),
    ]);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(urls()).toEqual(["/x/ada/?u=ada&page=1&limit=10"]);
    expect(logged("warn")).toContain('"pw"');
  });

  it("nor when another field shares the id of the password", async () => {
    await renderForm([
      text("pw", { visibility: false }),
      { fieldId: "pw", type: "password", _defaultValue: "secret1" },
      select({ endpoint: "/x", params: { p: "pw" } }),
    ]);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(urls().join()).not.toContain("secret1");
  });

  it.each<[string, any, any]>([
    ["a list", "pw", { params: { p: ["pw"] } }],
    ["a list in a list", "pw", { params: { p: [["pw"]] } }],
    ["a fieldId that is a number", 7, { params: { p: "7" } }],
    ["a number", 7, { params: { p: 7 } }],
    ["a number in the endpoint", 7, { endpoint: "/x/{{7}}" }],
  ])("nor through %s", async (_, fieldId, dynamicOptions) => {
    await renderForm([
      { fieldId, type: "password", _defaultValue: "secret1" },
      select({ endpoint: "/x", ...dynamicOptions }),
    ]);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(urls().join()).not.toContain("secret1");
  });

  it("nor for a gridview or while it is typed", async () => {
    await renderForm([
      { fieldId: "pw", type: "password", label: "pw" },
      {
        fieldId: "s",
        type: "gridview",
        dynamicOptions: { endpoint: "/x/{{pw}}", dependsOn: ["pw"] },
      },
    ]);
    type("pw", "secret1");
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2), {
      timeout: 2000,
    });
    expect(urls().join()).not.toContain("secret1");
  });

  const evil = "https://evil.example";
  const ok = "https://api.example.com";
  const allowed = { props: { allowedOrigins: [ok] } };

  it.each<[string, any, any]>([
    ["an absolute URL", { endpoint: `${evil}/x` }, {}],
    ["a protocol-relative URL", { endpoint: "//evil.example/x" }, {}],
    ["backslashes", { endpoint: "/\\evil.example/x" }, {}],
    ["credentials", { endpoint: "https://api.example.com@evil.example" }, {}],
    ["a longer host", { endpoint: `${ok}.evil.example/x` }, {}],
    ["another protocol", { endpoint: "http://api.example.com/x" }, {}],
    ["another port", { endpoint: `${ok}:8443/x` }, {}],
    ["baseUrl", { endpoint: "/x" }, { baseUrl: evil }],
    ["a leading value", { endpoint: "{{a}}/x" }, {}],
    ["an invalid URL", { endpoint: "https://" }, {}],
  ])("allowedOrigins stops %s", async (_, config, rest) => {
    await renderForm([text("a", { _defaultValue: evil }), select(config)], {
      ...rest,
      ...allowed,
    });
    await sleep(20);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(logged("error")).toContain("allowedOrigins");
  });

  it.each<[string, any, any]>([
    ["the page's own origin", { endpoint: "/x" }, {}],
    ["a relative path", { endpoint: "x" }, {}],
    ["an allowed origin", { endpoint: `${ok}/x` }, {}],
    ["an allowed baseUrl", { endpoint: "/x" }, { baseUrl: `${ok}/v1` }],
    ["an allowed leading value", { endpoint: "{{a}}/x" }, {}],
  ])("allowedOrigins lets %s through", async (_, config, rest) => {
    await renderForm([text("a", { _defaultValue: ok }), select(config)], {
      ...rest,
      ...allowed,
    });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(console.error).not.toHaveBeenCalled();
  });

  it("an empty list leaves only the page's own origin", async () => {
    await renderForm([select({ endpoint: `${ok}/x` })], {
      props: { allowedOrigins: [] },
    });
    await sleep(20);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("without allowedOrigins every address is requested, also if the schema names it", async () => {
    await renderForm([select({ endpoint: `${evil}/x`, allowedOrigins: [] })], {
      allowedOrigins: [],
      options: { allowedOrigins: [] },
    });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  });

  describe("through providers", () => {
    const formData = schema([select({ endpoint: `${evil}/x` })]);
    const blocked = async (form: React.ReactElement) => {
      render(form);
      await screen.findByText("Submit");
      await sleep(20);
      return !fetchMock.mock.calls.length;
    };

    it("a customProvider around FormProvider that forwards nothing", async () => {
      const Custom = ({ children, formSchema }: any) => (
        <FormProvider formSchema={formSchema}>{children}</FormProvider>
      );
      expect(
        await blocked(
          <DynamicForm
            formData={formData}
            customProvider={Custom}
            allowedOrigins={[ok]}
          />
        )
      ).toBe(true);
    });

    it("FormProvider around DynamicForm", async () => {
      expect(
        await blocked(
          <FormProvider formSchema={formData} allowedOrigins={[ok]}>
            <DynamicForm formData={formData} />
          </FormProvider>
        )
      ).toBe(true);
    });

    it("FormRegistryProvider", async () => {
      expect(
        await blocked(
          <FormRegistryProvider>
            <DynamicForm formData={formData} allowedOrigins={[ok]} />
          </FormRegistryProvider>
        )
      ).toBe(true);
    });

    it("says so when an outer FormProvider makes it useless", async () => {
      expect(
        await blocked(
          <FormProvider formSchema={formData}>
            <DynamicForm formData={formData} allowedOrigins={[ok]} />
          </FormProvider>
        )
      ).toBe(false);
      expect(logged("error")).toContain(
        "allowedOrigins only works on the outermost"
      );
    });
  });
});

describe("malformed schemas", () => {
  it.each([undefined, null, "text", 5, {}])(
    "fields that are %j leave an empty form",
    async (fields) => {
      const { submit } = await renderForm(fields as any);
      expect((await submit()).isValid).toBe(true);
    }
  );

  it.each([undefined, null, "text", 5, {}])(
    "nested fields that are %j leave the rest of the form",
    async (fields) => {
      const { submit } = await renderForm([
        { fieldId: "c", type: "container", as: "div", fields },
        { fieldId: "g", type: "group", label: "g", fields },
        null,
        "text",
        text("a"),
      ]);
      type("a", "1");
      expect(await submit()).toEqual({ values: { a: "1" }, isValid: true });
    }
  );

  it.each(["select", "multiSelect", "radio", "checkbox"])(
    "options of a %s that are no list",
    async (fieldType) => {
      await renderForm(
        ["a,b", 5, { a: 1 }].map((options, i) => ({
          fieldId: `f${i}`,
          type: fieldType,
          options,
        }))
      );
      expect(byId("f0")).toBeInTheDocument();
      expect(byId("f2")).toBeInTheDocument();
    }
  );

  it.each<[string, any, any?]>([
    ["an empty option of a select", { type: "select", options: [null] }],
    ["of a multiSelect", { type: "multiSelect", options: [null, "b"] }],
    ["of a radio", { type: "radio", options: [null] }],
    ["of a checkbox", { type: "checkbox", options: [null] }],
    ...["select", "multiSelect", "radio", "checkbox"].map(
      (type): [string, any] => [
        `an object as the label of an option of a ${type}`,
        { type, options: [{ value: 1, label: { a: 1 } }] },
      ]
    ),
    ["an object as label", { label: { a: 1 }, description: { a: 1 } }],
    ["a list of objects as label", { label: [{ a: 1 }] }],
    ["an object as content", { type: "content", content: { a: 1 } }],
    ["`fn` that is no function", { type: "content", content: { fn: "x" } }],
    ["`fn` of a condition", { visibility: { fn: "x" }, options: { fn: "x" } }],
    ["an object as text", { type: "button", text: { a: 1 }, icon: { a: 1 } }],
    [
      "objects around a group",
      { type: "container", fields: [], header: { a: 1 }, children: { a: 1 } },
    ],
    ["an object as message", { required: true, requiredMessage: { a: 1 } }],
    ["mergeClassNames that is text", {}, { mergeClassNames: "x" }],
    ["a control that is an object", {}, { components: { input: {} } }],
    ["components that are null", {}, { components: null }],
  ])("%s", async (_, rest, theme) => {
    const { submit } = await renderForm(
      [{ ...text("a"), ...rest }, text("b")],
      {
        options: { theme },
      }
    );
    await submit();
    expect(byId("b")).toBeInTheDocument();
  });

  it("an app's mergeClassNames survives a schema's wrong one", async () => {
    const mergeClassNames = vi.fn((...names: string[]) => names.join(" "));
    render(
      <FormThemeProvider theme={{ mergeClassNames }}>
        <DynamicForm
          formData={schema([text("a")], {
            options: { theme: { mergeClassNames: "x" } },
          })}
        />
      </FormThemeProvider>
    );
    await screen.findByText("Submit");
    expect(mergeClassNames).toHaveBeenCalled();
  });

  it("a registered type may use `options` its own way", async () => {
    registerField("rating", ({ options }: any) => <i>{options.max} stars</i>);
    await renderForm([{ fieldId: "r", type: "rating", options: { max: 7 } }]);
    expect(screen.getByText("7 stars")).toBeInTheDocument();
    unregisterField("rating");
  });

  it("keeps the same objects of a valid schema", async () => {
    let seen: any;
    const Custom = ({ children, formSchema }: any) => {
      seen = formSchema;
      return <FormProvider formSchema={formSchema}>{children}</FormProvider>;
    };
    const formData = schema([
      { fieldId: "g", type: "group", fields: [text("a")] },
    ]);
    render(<DynamicForm formData={formData} customProvider={Custom} />);
    await screen.findByText("Submit");
    expect(seen).toBe(formData);
  });

  it.each([
    [{ pattern: "[a-", message: "Wrong" }, "Wrong"],
    [{ pattern: "[a-" }, "Invalid value"],
    [{ type: "password", specialCharsPattern: "(" }, "Invalid value"],
  ])("the rule %j fails instead of throwing", async (rule, message) => {
    const { submit } = await renderForm([text("a", { validation: [rule] })]);
    type("a", "Abcdefg1");
    expect((await submit()).isValid).toBe(false);
    expect(screen.getByRole("alert")).toHaveTextContent(message);
    expect(logged("error")).toMatch(/regular expression/i);
  });

  it("a validation that is no list is ignored", async () => {
    const { submit } = await renderForm([text("a", { validation: "email" })]);
    type("a", "x");
    expect((await submit()).isValid).toBe(true);
  });

  it("warns about an unknown field type", async () => {
    await renderForm([text("a", { type: "txt" })]);
    expect(logged("warn")).toContain('unknown field type "txt"');
  });
});
