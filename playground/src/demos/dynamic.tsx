import type { FormDataCollectionType } from "react-forminate";
import { DemoForm } from "../components/DemoForm";
import type { Demo } from "./types";

type Country = { code: string; name: string };
type Product = { id: number; name: string; price: number };

const schema: FormDataCollectionType = {
  formId: "dynamic-demo",
  fields: [
    {
      fieldId: "country",
      type: "select",
      label: "Country (fetched on init)",
      placeholder: "Select a country",
      required: true,
      dynamicOptions: {
        endpoint: "/api/countries",
        fetchOnInit: true,
        transformResponse: (res: Country[]) =>
          res.map((c) => ({ value: c.code, label: c.name })),
      },
    },
    {
      fieldId: "city",
      type: "select",
      label: "City (depends on country)",
      placeholder: "Select a city",
      required: true,
      dynamicOptions: {
        endpoint: "/api/countries/{{country}}/cities",
        dependsOn: ["country"],
        transformResponse: (res: string[]) =>
          res.map((name) => ({ value: name, label: name })),
      },
    },
    {
      fieldId: "product",
      type: "gridview",
      label: "Product (paginated gridview)",
      dynamicOptions: {
        endpoint: "/api/products",
        resultPath: "data",
        // maxPage is hard-coded: metadataPath is typed but not used to find the last page.
        pagination: { limit: 6, pageMode: "page", startPage: 1, maxPage: 4 },
        transformResponse: (res: Product[]) =>
          res.map((p) => ({ value: p.id, label: `${p.name} — $${p.price}` })),
      },
    },
  ],
};

export const dynamicDemo: Demo = {
  id: "dynamic",
  title: "API-driven fields",
  summary:
    "Options loaded from the playground's mock API (/api/*): fetch on init, a cascading select with {{placeholder}} endpoints, and a paginated gridview.",
  covers: [
    "dynamicOptions",
    "fetchOnInit",
    "dependsOn",
    "transformResponse",
    "resultPath",
    "gridview",
    "pagination",
  ],
  knownIssues: [
    "Changing the country keeps the old city in form state (e.g. Osaka with Germany) while the select shows the first new option, so submit sends a stale value.",
    "pagination.metadataPath is typed but unused, so the gridview can't detect the last page on its own; this demo hard-codes maxPage: 4.",
    "Every dynamicOptions request gets ?page=1&limit=10 appended, even without pagination (e.g. /api/countries?page=1&limit=10).",
    'Under React StrictMode the first request is aborted and the abort is treated as a failure, producing "[Retry] Failed fetching …" console warnings.',
  ],
  render: () => <DemoForm schema={schema} />,
};
