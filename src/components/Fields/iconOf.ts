import { asNode, isComponent, isMarker, warnOnce } from "@/utils";
import { createElement, isValidElement, ReactNode } from "react";

/** An icon that the schema puts in place of a built-in one, or that one. */
export const iconOf = (
  { fieldId, icons }: { fieldId: string; icons?: Record<string, any> },
  name: string,
  builtIn?: ReactNode
): ReactNode => {
  const icon = icons?.[name];
  if (isMarker(icon))
    warnOnce(
      `"icons.${name}" of the field "${fieldId}" needs parseSchema, which is ignored.`
    );
  return (
    (isComponent(icon) && !isValidElement(icon)
      ? createElement(icon)
      : asNode(icon)) ?? builtIn
  );
};
