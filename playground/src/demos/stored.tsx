import { useMemo, useState } from "react";
import {
  parseSchema,
  stringifySchema,
  validateSchema,
  type FormDataCollectionType,
} from "react-forminate";
import { DemoForm } from "../components/DemoForm";
import type { Demo } from "./types";

const FORM_ID = "stored-demo";

// What the server can't store: it needs the network.
const isFree = async (value: unknown) => {
  await new Promise((resolve) => setTimeout(resolve, 300));
  return value !== "admin";
};
const host = { isFree };

const schema: FormDataCollectionType = {
  formId: FORM_ID,
  fields: [
    {
      fieldId: "title",
      type: "radio",
      label: "Title",
      layout: "inline",
      options: ["Dr", "Prof"],
    },
    {
      fieldId: "name",
      type: "text",
      label: {
        fn: ({ values }) => `${values.title || "Your"} name`,
        dependsOn: ["title"],
      },
      placeholder: '"admin" is taken',
      required: true,
      validation: [
        { custom: isFree, message: "This name is taken" },
        {
          custom: (value) => String(value) === String(value).trim(),
          message: "Remove the spaces around it",
        },
      ],
    },
    {
      fieldId: "country",
      type: "select",
      label: "Country",
      options: ["DE", "IR", "US"],
    },
    {
      fieldId: "vat",
      type: "text",
      label: "VAT number",
      validation: {
        fn: ({ values }) => {
          const rules: Record<string, { pattern: string; message: string }> = {
            DE: { pattern: "^DE\\d{9}$", message: "DE and 9 digits" },
            IR: { pattern: "^\\d{11}$", message: "11 digits" },
          };
          const rule = rules[String(values.country)];
          return rule ? [rule] : [];
        },
        dependsOn: ["country"],
      },
    },
    {
      fieldId: "visit",
      type: "date",
      label: "Visit us on a weekday",
      validation: [
        {
          custom: (value) => {
            const day = new Date(String(value)).getDay();
            return day !== 0 && day !== 6; // no weekend
          },
          message: "We are closed at the weekend",
        },
      ],
    },
  ],
};

const StoredDemo = () => {
  const [json, setJson] = useState(() =>
    JSON.stringify(JSON.parse(stringifySchema(schema, { host })), null, 2)
  );
  const { parsed, problems } = useMemo(() => {
    try {
      const stored = JSON.parse(json);
      const issues = validateSchema(stored, {
        hostNames: Object.keys(host),
        parseSchema,
      });
      return {
        parsed: parseSchema(stored, { host }),
        problems: issues.map(({ path, message }) => `${path}: ${message}`),
      };
    } catch (error) {
      return { problems: [String(error)] };
    }
  }, [json]);

  return (
    <>
      <label className="stored">
        What the database holds. Change a function, and the form follows:
        <textarea
          rows={16}
          spellCheck={false}
          value={json}
          onChange={(event) => setJson(event.target.value)}
        />
      </label>
      {problems.length > 0 && (
        <ul role="alert">
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      )}
      {parsed && <DemoForm schema={parsed} />}
    </>
  );
};

export const storedDemo: Demo = {
  id: "stored",
  title: "Schemas from a database",
  summary:
    "stringifySchema turns a schema with functions into JSON, and parseSchema makes a form of it again, without running any code from the text.",
  covers: ["stringifySchema", "parseSchema", "$fn", "$host", "validateSchema"],
  render: () => <StoredDemo />,
};
