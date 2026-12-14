import type { FormDataCollectionType } from "react-forminate";
import { DemoForm } from "../components/DemoForm";
import type { Demo } from "./types";

const Card = ({ children }: { children?: React.ReactNode }) => (
  <div className="custom-container">{children}</div>
);

const schema: FormDataCollectionType = {
  formId: "layout-demo",
  options: { layout: { layoutType: "grid" } },
  fields: [
    {
      fieldId: "intro",
      type: "content",
      as: "div",
      content: (
        <p className="note">
          A <strong>content</strong> field: any JSX inside the schema.
        </p>
      ),
    },
    {
      fieldId: "personal",
      type: "group",
      as: "fieldset",
      label: "Personal details (group)",
      fields: [
        { fieldId: "firstName", type: "text", label: "First name" },
        { fieldId: "lastName", type: "text", label: "Last name" },
      ],
    },
    {
      fieldId: "address",
      type: "container",
      as: "section",
      columns: 2,
      gap: 16,
      header: <h4>Address (container, 2 columns)</h4>,
      fields: [
        { fieldId: "street", type: "text", label: "Street" },
        { fieldId: "city", type: "text", label: "City" },
        { fieldId: "zip", type: "text", label: "ZIP" },
        { fieldId: "country", type: "text", label: "Country" },
      ],
      itemsParentAttributes: { street: { colSpan: 2 } },
    },
    {
      fieldId: "gap",
      type: "spacer",
      as: "div",
      height: 24,
    },
    {
      fieldId: "customBox",
      type: "container",
      as: Card,
      fields: [
        {
          fieldId: "note",
          type: "textarea",
          label: "Container rendered as a custom React component",
          rows: 2,
        },
      ],
    },
    {
      fieldId: "half",
      type: "text",
      label: "6 columns, offset 3 (grid offsets)",
      gridColumn: 6,
      offsetColumnStart: 3,
      offsetColumnEnd: 3,
    },
  ],
};

export const layoutDemo: Demo = {
  id: "layout",
  title: "Layout & structure",
  summary:
    "Structural fields: group (fieldset), container (columns, header, custom component), spacer, content, plus grid offsets.",
  covers: ["group", "container", "spacer", "content", "gridColumn", "offsets"],
  render: () => <DemoForm schema={schema} />,
};
