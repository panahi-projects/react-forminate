import { getValidJSXProps, pickProps } from "@/utils";

// Schema props that mean something to the library but not to a DOM element.
const SCHEMA_PROPS = new Set([
  "type",
  "label",
  "description",
  "required",
  "disabled",
  "requiredMessage",
  "validation",
  "visibility",
  "fields",
  "events",
  "styles",
  "containerClassName",
  "containerStyles",
  "labelClassName",
  "labelStyles",
  "classNames",
  "disableDefaultStyling",
  "_defaultValue",
  "params",
  "meta",
  "extraProps",
  "errorClassName",
  "errorStyles",
  "errorComponent",
  "descriptionClassName",
  "descriptionStyles",
  "descriptionComponent",
  "ariaLabel",
  "ariaLabelledby",
  "ariaDescribedby",
  "ariaInvalid",
  "ariaRequired",
  "ariaDisabled",
  "ariaHidden",
  "ariaLive",
  "gridColumn",
  "gridRow",
  "offsetColumnStart",
  "offsetColumnEnd",
  "offsetColumnStartStyles",
  "offsetColumnEndStyles",
  "offsetStartChildren",
  "offsetEndChildren",
]);

/**
 * What a schema may set on an element: the known attributes, and handlers that
 * are functions, which JSON can't hold.
 */
export const elementProps = (props: Record<string, any>) => ({
  ...pickProps(
    props,
    (key, value) => /^on[A-Z]/.test(key) && typeof value === "function"
  ),
  ...getValidJSXProps(props, ["type", "required", "disabled"]),
});

/**
 * For a React component in `as`, which can take any prop. Leaves out raw HTML
 * and, next to `is`, handlers written as text: React 18 takes an element with
 * `is` for a custom one and lets the browser run them.
 */
export const componentProps = (props: Record<string, any>) =>
  pickProps(
    props,
    (key, value) =>
      key !== "dangerouslySetInnerHTML" &&
      !(
        typeof props.is === "string" &&
        /^on/i.test(key) &&
        typeof value !== "function"
      )
  );

export const withoutSchemaProps = (props: Record<string, any>) =>
  pickProps(componentProps(props), (key) => !SCHEMA_PROPS.has(key));
