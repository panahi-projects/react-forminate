import type { FormDataCollectionType } from "react-forminate";
import { DemoForm } from "../components/DemoForm";
import type { Demo } from "./types";

const schema: FormDataCollectionType = {
  formId: "files-demo",
  fields: [
    {
      fieldId: "avatar",
      type: "file",
      label: "Avatar (image, base64, preview, ≤ 2 MB)",
      accept: "image/*",
      preview: true,
      maxSizeMB: 2,
      storageFormat: "base64",
      required: true,
    },
    {
      fieldId: "documents",
      type: "file",
      label: "Documents (multiple, PDF/text, metadata)",
      accept: ".pdf,.txt",
      fileTypes: ["application/pdf", "text/plain"],
      multiple: true,
      minFiles: 1,
      maxSizeMB: 5,
      storageFormat: "metadata",
    },
    {
      fieldId: "raw",
      type: "file",
      label: "Any file (raw File object)",
      storageFormat: "file",
    },
  ],
};

export const filesDemo: Demo = {
  id: "files",
  title: "File uploads",
  summary:
    "The file field in three storage formats. Watch the live values panel to see what each format stores.",
  covers: ["file", "preview", "maxSizeMB", "multiple", "storageFormat"],
  knownIssues: [
    "maxSizeMB, minFiles and fileTypes are typed but never enforced: oversized files and wrong types are stored and the form submits as valid. Only the native accept attribute filters, and only in the file picker.",
    "A multiple file field stores one object for one file and an array for two or more (InputFileField.tsx), so the value's shape depends on how many files were picked.",
  ],
  render: () => <DemoForm schema={schema} />,
};
