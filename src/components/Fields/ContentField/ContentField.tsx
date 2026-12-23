import { useField } from "@/hooks";
import { ContentFieldType } from "@/types";
import { asNode } from "@/utils";
import { safeElement } from "../safeElement";

const ContentField: React.FC<ContentFieldType> = (props) => {
  const { processedProps } = useField(props);
  const content = asNode(processedProps.content);
  const Component = safeElement(processedProps.as, content != null);
  return (
    <Component
      className={processedProps.className}
      style={{ ...processedProps.styles, ...processedProps.style }}
    >
      {content}
    </Component>
  );
};

export default ContentField;
