import type {
  FormDataCollectionType,
  OptionsStatusType,
} from "react-forminate";
import { DemoForm } from "../components/DemoForm";
import type { Demo } from "./types";

const farsi: OptionsStatusType = {
  loadingText: "در حال دریافت گزینه‌ها…",
  emptyText: "گزینه‌ای نیست.",
  errorText: "گزینه‌ها دریافت نشد.",
  retryText: "تلاش دوباره",
};

const schema: FormDataCollectionType = {
  formId: "option-states-demo",
  fields: [
    {
      fieldId: "country",
      type: "radio",
      label: "Country (radio, slow)",
      layout: "inline",
      dynamicOptions: {
        endpoint: "/api/slow",
        fetchOnInit: true,
      },
    },
    {
      fieldId: "cities",
      type: "checkbox",
      label: "Cities (checkbox, depends on the country)",
      dynamicOptions: {
        endpoint: "/api/countries/{{country}}/cities",
        dependsOn: "country",
      },
    },
    {
      fieldId: "nothing",
      type: "select",
      label: "Select without results",
      dynamicOptions: { endpoint: "/api/empty", fetchOnInit: true },
    },
    ...(["select", "multiSelect", "radio", "gridview"] as const).map(
      (type) => ({
        fieldId: `flaky-${type}`,
        type,
        label: `${type}: fails until you try again`,
        dynamicOptions: {
          endpoint: `/api/flaky?for=${type}`,
          fetchOnInit: true,
        },
      })
    ),
    {
      fieldId: "farsi",
      type: "select",
      label: "با متن‌های فارسی",
      containerStyles: { direction: "rtl" },
      dynamicOptions: {
        endpoint: "/api/flaky?for=farsi",
        fetchOnInit: true,
        status: farsi,
      },
    },
  ],
};

export const optionStatesDemo: Demo = {
  id: "option-states",
  title: "Loading, empty and failed options",
  summary:
    "What a field with dynamicOptions says while its options load, when there are none, and when they can't be loaded. Reload the page to make the requests fail again.",
  covers: [
    "dynamicOptions on radio and checkbox",
    "loading, empty and failed",
    "Try again",
    "dynamicOptions.status texts",
  ],
  render: () => <DemoForm schema={schema} />,
};
