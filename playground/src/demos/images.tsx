import { useMemo, useState } from "react";
import type { FormDataCollectionType } from "react-forminate";
import { DemoForm } from "../components/DemoForm";
import type { Demo } from "./types";

const PLANE = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#4f46e5" d="M2 21 23 12 2 3v7l15 2-15 2z"/></svg>'
)}`;

const schemaWith = (src: string): FormDataCollectionType => ({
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
  ],
});

const ImagesDemo = () => {
  const [src, setSrc] = useState(PLANE);
  const [isRtl, setIsRtl] = useState(false);
  const schema = useMemo(() => schemaWith(src), [src]);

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
  title: "Images",
  summary: "A content field with src shows an image beside the title.",
  covers: ["content", "src", "alt"],
  render: () => <ImagesDemo />,
};
