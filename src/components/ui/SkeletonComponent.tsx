import { FieldLayout } from "@/types";
import React from "react";
import "./SkeletonComponentStyle.css";

export type SkeletonComponentType =
  | "text"
  | "checkbox"
  | "radio"
  | "textarea"
  | "select"
  | "grid";

interface SkeletonComponentProps {
  type: SkeletonComponentType;
  itemsCount: number;
  layout: FieldLayout;
}

const bar = (
  part: string,
  height: number,
  width: string | number,
  opacity = 0.2
) => (
  // Each bar sits on a line of text, which spaces them.
  <div>
    <span
      className={`rf-skeleton skeleton-${part}`}
      style={{ height, width, opacity }}
    />
  </div>
);

const SkeletonComponent: React.FC<SkeletonComponentProps> = ({
  type,
  itemsCount,
  layout,
}) => {
  const items = (list: string, item: string, content: React.ReactNode) => (
    <div className={`skeleton-${list}-container ${layout}`}>
      {Array.from({ length: itemsCount }, (_, index) => (
        <div key={index} className={`skeleton-${item}-item`}>
          {content}
        </div>
      ))}
    </div>
  );

  // The form itself announces that its fields are loading.
  return (
    <div className="skeleton-container" aria-hidden="true">
      {type === "checkbox" || type === "radio" ? (
        items(
          "options",
          "option",
          <>
            {bar(`option-control ${type}`, 16, 16, 0.5)}
            {bar("option-label", 10, 80)}
          </>
        )
      ) : type === "grid" ? (
        items(
          "grid",
          "grid",
          <>
            {bar("grid-image", 120, "100%", 0.5)}
            {bar("grid-title", 16, "80%")}
            {bar("grid-subtitle", 12, "60%")}
          </>
        )
      ) : (
        <>
          {bar("label", 10, "25%")}
          {bar("field", type === "textarea" ? 100 : 40, "100%", 0.5)}
          {bar("description", 6, "40%", 0.1)}
        </>
      )}
    </div>
  );
};

export default React.memo(SkeletonComponent);
