// Attributes a schema may set. Raw HTML is left out, and so are formAction and
// its like: with `form`, a button could send another form of the page away.
export const JSX_ATTRIBUTES = [
  // React-specific
  "className",
  "htmlFor",
  "defaultValue",
  "defaultChecked",
  "onChange",
  "onClick",
  "onBlur",
  "onFocus",
  "onKeyDown",
  "onKeyUp",
  "onMouseEnter",
  "onMouseLeave",
  "onInput",
  "onSubmit",
  "onInvalid",
  "children",
  "key",
  "ref",
  "style",
  "suppressContentEditableWarning",
  "suppressHydrationWarning",

  // Accessibility (getValidJSXProps also accepts every aria-* and data-*)
  "role",
  "tabIndex",

  // Form/input related
  "name",
  "type",
  "value",
  "placeholder",
  "checked",
  "disabled",
  "readOnly",
  "required",
  "min",
  "max",
  "minLength",
  "maxLength",
  "pattern",
  "step",
  "multiple",
  "accept",
  "autoFocus",
  "autoComplete",
  "autocomplete",
  "size",
  "autoCorrect",
  "spellCheck",
  "form",
  "inputMode",
  "list",
  "rows",
  "cols",
  "wrap",
  "dirName",
  "capture",
  "webkitdirectory",
  "enterKeyHint",
  "autoCapitalize",
  "autocapitalize",
  "autocorrect",
  "autofocus",
  "spellcheck",
  "writingSuggestions",
  "popoverTarget",
  "popoverTargetAction",

  // Common HTML attributes
  "id",
  "title",
  "hidden",
  "dir",
  "lang",
  "contentEditable",
  "draggable",
  "accessKey",
  "translate",
  "slot",
  "part",
  "nonce",
  "inert",
  "popover",

  // Media
  "src",
  "alt",
  "width",
  "height",
  "poster",
  "preload",
  "controls",
  "muted",
  "loop",
  "playsInline",

  // Anchor/link
  "href",
  "target",
  "download",
  "rel",

  // Add more if needed
] as const;

export const ARRAY_FIELD_TYPES = ["checkbox", "multiSelect"] as string[];

// React node properties that can't be serialized
export const REACT_NODE_PROPS = [
  "offsetStartChildren",
  "offsetEndChildren",
  "children",
  "header",
  "footer",
  "content",
  "component",
] as string[];

export const FIELDS_WITHOUT_LABEL = [
  "spacer",
  "content",
  "button",
  "group",
  "container",
] as string[];

// Built-in types whose `options` have to be a list
export const CHOICE_FIELD_TYPES = [
  "select",
  "multiSelect",
  "radio",
  "checkbox",
] as string[];
