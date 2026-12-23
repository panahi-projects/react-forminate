import { useFormTheme } from "@/context/FormTheme";
import { useClassNames } from "@/hooks/useClassNames";
import { BaseField } from "@/types";
import React, { ReactNode } from "react";

type Cell = Pick<BaseField, "gridColumn" | "gridRow">;

/** The place of a field in a grid layout. */
export const useCellPlacement = ({ gridColumn, gridRow }: Cell) => {
  // Fields laid out by the theme's classes keep to the default placement.
  const byClass = !!useFormTheme().classNames?.fields;
  return {
    gridColumn: gridColumn ?? (byClass ? undefined : 12),
    gridRow: gridRow ?? (byClass ? undefined : 1),
  };
};

/** Holds the place of a field while something else is shown in its stead. */
export const FieldCell: React.FC<{
  field: Partial<BaseField>;
  children: ReactNode;
}> = ({ field, children }) => {
  const cn = useClassNames(field);
  const { gridColumn, gridRow } = useCellPlacement(field);
  return (
    <div
      className={cn("container", false, field.containerClassName)}
      style={{
        gridColumn: gridColumn && `span ${gridColumn}`,
        gridRow: gridRow && `span ${gridRow}`,
      }}
      data-grid-column={gridColumn}
      data-grid-row={gridRow}
    >
      {children}
    </div>
  );
};
