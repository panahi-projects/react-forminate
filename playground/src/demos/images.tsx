import { useMemo, useState } from "react";
import { parseSchema } from "react-forminate";
import { DemoForm } from "../components/DemoForm";
import type { Demo } from "./types";

const PLANE = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#4f46e5" d="M2 21 23 12 2 3v7l15 2-15 2z"/></svg>'
)}`;

const UploadIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
    <path
      fill="currentColor"
      d="M11 16V8L8 11 6.5 9.5 12 4l5.5 5.5L16 11l-3-3v8zM4 20v-5h2v3h12v-3h2v5z"
    />
  </svg>
);
// The app decides what these names stand for; the JSON holds only the names.
const host = { upload: UploadIcon, down: "⌄", cross: "✕" };

const jsonWith = (src: string) => ({
  formId: "images-demo",
  options: { layout: { layoutType: "grid" } },
  fields: [
    {
      fieldId: "heading",
      type: "content",
      as: "h3",
      content: "Contact us",
      gridColumn: 9,
    },
    {
      fieldId: "plane",
      type: "content",
      src,
      alt: "",
      width: 72,
      height: 72,
      gridColumn: 3,
      styles: { marginInlineStart: "auto" },
    },
    { fieldId: "email", type: "email", label: "Email", required: true },
    {
      fieldId: "topics",
      type: "multiSelect",
      label: "Topics",
      options: ["Orders", "Returns", "Other"],
      _defaultValue: ["Orders"],
      icons: { chevron: { $host: "down" }, remove: { $host: "cross" } },
    },
    {
      fieldId: "document",
      type: "file",
      label: "Document",
      icons: { upload: { $host: "upload" }, remove: { $host: "cross" } },
    },
  ],
});

const ImagesDemo = () => {
  const [src, setSrc] = useState(PLANE);
  const [isRtl, setIsRtl] = useState(false);
  const schema = useMemo(() => parseSchema(jsonWith(src), { host }), [src]);

  const choose = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setSrc(reader.result as string);
    reader.readAsDataURL(file);
  };

  return (
    <div dir={isRtl ? "rtl" : undefined}>
      <DemoForm
        schema={schema}
        toolbar={
          <p>
            <label>
              Another image, stored in the schema:{" "}
              <input
                type="file"
                accept="image/*"
                onChange={(event) => choose(event.target.files?.[0])}
              />
            </label>{" "}
            <label>
              <input
                type="checkbox"
                checked={isRtl}
                onChange={(event) => setIsRtl(event.target.checked)}
              />{" "}
              right to left
            </label>
          </p>
        }
      />
    </div>
  );
};

export const imagesDemo: Demo = {
  id: "images",
  title: "Images and icons",
  summary:
    "A content field with src shows an image beside the title. The icons of the other fields are names in the JSON.",
  covers: ["content", "src", "alt", "icons", "$host"],
  render: () => <ImagesDemo />,
};
