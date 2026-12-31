import type { AllHTMLAttributes, InputHTMLAttributes } from "react";
import { isAllowedControl } from "./components/DynamicForm/schemaTheme";
import {
  isRegisteredField,
  knownFieldTypes,
} from "./components/DynamicFormField/fieldRegistry";
import { isAllowedElement } from "./components/Fields/safeElement";
import { CHOICE_FIELD_TYPES, JSX_ATTRIBUTES } from "./constants";
import {
  checkAddress,
  METHODS,
  PLACEHOLDER,
  problemWithHeader,
} from "./eventActions/requestAccess";
import { validationEngine } from "./helpers";
import { builtIn, ruleKinds } from "./helpers/validation/validationStrategies";
import { bindMarkers, markerOf } from "./storedFunctions/bindMarkers";
import { copyData, strayMarkers } from "./storedFunctions/places";
import {
  APIPaginationType,
  CustomEventHandlers,
  dynamicOptionsType,
  EventAction,
  EventRequest,
  FormDataCollectionType,
  FormFieldType,
  FormOptions,
  OptionsStatusType,
  ParseSchemaOptions,
  SubmitDetailsType,
  ValidationRule,
  VisibilityConditionType,
} from "./types";
import { asNode, asStyle, MAX_CONDITIONS, withBaseUrl } from "./utils";

export interface SchemaIssue {
  /** An error does not work as written; a warning may be intended. */
  severity: "error" | "warning";
  /** Where it is, e.g. `fields[0].validation[1].pattern`. */
  path: string;
  message: string;
}

export interface ValidateSchemaOptions {
  /**
   * Names of the field types and validation rules that the app registers but
   * that are not registered where the schema is checked, e.g. on a server.
   */
  customTypes?: string[];
  /**
   * The names that the app hands to `parseSchema` in `host`. Without them,
   * `{ $host }` is not checked against anything.
   */
  hostNames?: string[];
  /**
   * The `allowedEndpoints` of the form, to report requests that it refuses. For
   * entries without a site, the page's own one is used if there is a page.
   */
  allowedEndpoints?: string[];
  /**
   * The `parseSchema` of this package, to check the texts of stored functions,
   * `{ $fn }`, as well. An option, so that only apps that use it load it.
   */
  parseSchema?: (schema: object, options: ParseSchemaOptions) => unknown;
}

type Node = Record<string, any>;
// What the library adds to the attributes that some field types inherit.
type FieldKeyOf<T> = T extends unknown
  ? "onCopy" extends keyof T
    ? Exclude<
        keyof T,
        keyof AllHTMLAttributes<unknown> | keyof InputHTMLAttributes<unknown>
      >
    : keyof T
  : never;

// TypeScript's types are gone at run time. `Record` ties each list to its type:
// a property missing here, or one that no longer exists, does not compile.
const names = <K extends PropertyKey>(known: Record<K, 1>) =>
  Object.keys(known);

const knownNames = () => ({
  schema: names<keyof FormDataCollectionType>({
    formId: 1,
    title: 1,
    fields: 1,
    baseUrl: 1,
    description: 1,
    options: 1,
  }),
  options: names<keyof FormOptions>({
    debounce: 1,
    disableDefaultStyling: 1,
    dynamicOptionsStatus: 1,
    layout: 1,
    loading: 1,
    scrollOnErrorValidation: 1,
    skeleton: 1,
    submit: 1,
    theme: 1,
    validateFieldsOnBlur: 1,
  }),
  field: [
    ...JSX_ATTRIBUTES,
    ...names<FieldKeyOf<FormFieldType>>({
      _defaultValue: 1,
      allow: 1,
      alt: 1,
      ariaDescribedby: 1,
      ariaDisabled: 1,
      ariaHidden: 1,
      ariaInvalid: 1,
      ariaLabel: 1,
      ariaLabelledby: 1,
      ariaLive: 1,
      ariaRequired: 1,
      as: 1,
      backText: 1,
      buttonType: 1,
      children: 1,
      className: 1,
      classNames: 1,
      columns: 1,
      containerClassName: 1,
      containerStyles: 1,
      content: 1,
      debounce: 1,
      debounceSearch: 1,
      description: 1,
      descriptionClassName: 1,
      descriptionComponent: 1,
      descriptionStyles: 1,
      dirName: 1,
      disableDefaultStyling: 1,
      disabled: 1,
      doneText: 1,
      dynamicOptions: 1,
      errorClassName: 1,
      errorComponent: 1,
      errorStyles: 1,
      errorText: 1,
      events: 1,
      extraProps: 1,
      fieldId: 1,
      fields: 1,
      fileTypes: 1,
      footer: 1,
      for: 1,
      gap: 1,
      gridColumn: 1,
      gridRow: 1,
      header: 1,
      height: 1,
      icon: 1,
      iconBackgroundColor: 1,
      iconColor: 1,
      iconPosition: 1,
      iconSize: 1,
      icons: 1,
      initialStep: 1,
      innerItemsClassName: 1,
      innerItemsStyles: 1,
      itemsClassName: 1,
      itemsParentAttributes: 1,
      itemsStyles: 1,
      label: 1,
      labelClassName: 1,
      labelStyles: 1,
      layout: 1,
      legendClassName: 1,
      legendStyles: 1,
      loading: 1,
      lockedText: 1,
      maxSizeMB: 1,
      meta: 1,
      minFiles: 1,
      nextText: 1,
      offsetColumnEnd: 1,
      offsetColumnEndStyles: 1,
      offsetColumnStart: 1,
      offsetColumnStartStyles: 1,
      offsetEndChildren: 1,
      offsetStartChildren: 1,
      onClick: 1,
      onRemove: 1,
      onStepChange: 1,
      onUpload: 1,
      options: 1,
      orientation: 1,
      params: 1,
      presignedUrlFn: 1,
      preview: 1,
      progressText: 1,
      renameFile: 1,
      required: 1,
      requiredMessage: 1,
      role: 1,
      showClearAll: 1,
      singleNegativeAnswerValue: 1,
      singlePositiveAnswerValue: 1,
      size: 1,
      src: 1,
      stepLocked: 1,
      storageFormat: 1,
      storeLocally: 1,
      style: 1,
      styles: 1,
      text: 1,
      type: 1,
      uploadHeaders: 1,
      uploadMethod: 1,
      uploadUrl: 1,
      validateOnChange: 1,
      validation: 1,
      variant: 1,
      visibility: 1,
      width: 1,
    }),
  ].filter(
    // The form sets the value, so the attribute has no effect.
    (name) => name !== "defaultValue"
  ),
  rule: names<keyof ValidationRule>({
    allowRelative: 1,
    caseSensitive: 1,
    custom: 1,
    dependsOn: 1,
    equalTo: 1,
    fileTypes: 1,
    integer: 1,
    max: 1,
    maxDate: 1,
    maxItems: 1,
    maxLength: 1,
    maxSizeMB: 1,
    message: 1,
    min: 1,
    minDate: 1,
    minFiles: 1,
    minItems: 1,
    minLength: 1,
    multipleOf: 1,
    notEqualTo: 1,
    pattern: 1,
    requireAbsolute: 1,
    requireHttps: 1,
    requireLowerCase: 1,
    requireNumber: 1,
    requireSpecialChar: 1,
    requireUpperCase: 1,
    specialCharsPattern: 1,
    type: 1,
    validateAs: 1,
    when: 1,
  }),
  dynamicOptions: names<keyof dynamicOptionsType>({
    _cache: 1,
    cacheTime: 1,
    dependsOn: 1,
    endpoint: 1,
    fetchOnInit: 1,
    forceRefresh: 1,
    headers: 1,
    method: 1,
    pagination: 1,
    params: 1,
    resultPath: 1,
    status: 1,
    transformResponse: 1,
  }),
  pagination: names<keyof APIPaginationType>({
    limit: 1,
    limitKey: 1,
    maxPage: 1,
    metadataPath: 1,
    pageKey: 1,
    pageMode: 1,
    skipKey: 1,
    startPage: 1,
  }),
  submit: names<keyof SubmitDetailsType>({
    className: 1,
    component: 1,
    containerClassName: 1,
    containerStyles: 1,
    disabled: 1,
    loadingText: 1,
    styles: 1,
    text: 1,
    visible: 1,
  }),
  status: names<keyof OptionsStatusType>({
    emptyText: 1,
    errorText: 1,
    loadingText: 1,
    retryText: 1,
    visible: 1,
  }),
  event: names<keyof NonNullable<CustomEventHandlers["events"]>>({
    onCustomAddItems: 1,
    onCustomBlur: 1,
    onCustomChange: 1,
    onCustomChangeItems: 1,
    onCustomClick: 1,
    onCustomContextMenu: 1,
    onCustomFocus: 1,
    onCustomKeyDown: 1,
    onCustomKeyUp: 1,
    onCustomMouseDown: 1,
    onCustomMouseEnter: 1,
    onCustomMouseLeave: 1,
    onCustomRemove: 1,
    onCustomRemoveItems: 1,
    onCustomSearch: 1,
    onCustomUpload: 1,
  }),
  action: names<keyof EventAction>({
    else: 1,
    if: 1,
    message: 1,
    onError: 1,
    onSuccess: 1,
    request: 1,
    run: 1,
    set: 1,
    setOptions: 1,
    then: 1,
    tone: 1,
  }),
  request: names<keyof EventRequest>({
    body: 1,
    delay: 1,
    endpoint: 1,
    headers: 1,
    loadingText: 1,
    method: 1,
    query: 1,
    timeout: 1,
  }),
  condition: names<VisibilityConditionType>({
    contains: 1,
    equals: 1,
    greater_than: 1,
    greater_than_or_equal: 1,
    in: 1,
    less_than: 1,
    less_than_or_equal: 1,
    not_contains: 1,
    not_equals: 1,
    not_in: 1,
  }),
});

/** Typing mistakes between two words; swapped neighbours count as one. */
const distance = (a: string, b: string): number => {
  let beforeLast: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + cost);
      if (a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        row[j] = Math.min(row[j], beforeLast[j - 2] + 1);
    }
    beforeLast = last;
    last = row;
  }
  return last[b.length];
};

const closest = (word: string, candidates: string[]): string | undefined => {
  if (word.length < 4 || word.length > 40) return undefined;
  const lower = word.toLowerCase();
  const near = candidates
    .map((name) => ({ name, d: distance(lower, name.toLowerCase()) }))
    .sort((a, b) => a.d - b.d)[0];
  return near && near.d <= (word.length > 7 ? 2 : 1) ? near.name : undefined;
};

const isObject = (value: unknown): value is Node =>
  !!value && typeof value === "object" && !Array.isArray(value);

const isComputed = (value: unknown) =>
  typeof value === "function" || (isObject(value) && "fn" in value);

const listOf = (value: unknown): any[] => (Array.isArray(value) ? value : []);

/** For a message: a schema can hold values that `String` throws for. */
const show = (value: unknown): string => {
  try {
    return typeof value === "object" ? JSON.stringify(value) : String(value);
  } catch {
    return "[object]";
  }
};

// Properties that are rendered, so that an object in them has no meaning.
const NODES = [
  "label",
  "description",
  "content",
  "text",
  "icon",
  "placeholder",
  "header",
  "footer",
  "children",
  "offsetStartChildren",
  "offsetEndChildren",
  "nextText",
  "backText",
  "progressText",
  "lockedText",
  "doneText",
  "errorText",
];

// The icons that can be replaced.
const ICONS_OF: Record<string, string[]> = {
  file: ["upload", "remove"],
  multiSelect: ["chevron", "remove", "check"],
};

// Typed, but never built.
const WITHOUT_EFFECT = [
  "uploadUrl",
  "uploadHeaders",
  "uploadMethod",
  "presignedUrlFn",
  "renameFile",
  "storeLocally",
];

// Attributes that could run something, or send a form elsewhere.
const isIgnored = (name: string, value: unknown) =>
  /^(on[a-z]+|form(action|method|target|enctype|novalidate))$/i.test(name) &&
  typeof value !== "function";

// The events that only some types have, and the types that have few or none.
const EVENTS_OF: Record<string, string[]> = {
  file: ["onCustomUpload", "onCustomRemove"],
  multiSelect: [
    "onCustomAddItems",
    "onCustomChangeItems",
    "onCustomRemoveItems",
    "onCustomSearch",
  ],
};
const ONLY_EVENTS_OF: Record<string, string[]> = {
  gridview: ["onCustomBlur", "onCustomChange", "onCustomFocus"],
  group: [],
  container: [],
  content: [],
  spacer: [],
  multiStep: [],
  stepper: [],
};

const MAX_DEPTH = 100;

const placeholdersOf = (text: string) =>
  [...text.matchAll(/\{\{(.*?)\}\}/g)].map(([, id]) => id);

/** Whether a request to it can go to another site than the page's own. */
const leavesSite = (endpoint: string, baseUrl: unknown) => {
  const page = "http://page.invalid";
  const url = withBaseUrl(
    endpoint.replace(/\{\{.*?\}\}/g, "x"),
    typeof baseUrl === "string" ? baseUrl : undefined
  );
  try {
    return new URL(url, page).origin !== page;
  } catch {
    return true;
  }
};

const check = (
  schema: unknown,
  customTypes: unknown[],
  issues: SchemaIssue[],
  allowedEndpoints?: string[]
): void => {
  const error = (path: string, message: string) =>
    issues.push({ severity: "error", path, message });
  const warn = (path: string, message: string) =>
    issues.push({ severity: "warning", path, message });

  if (!isObject(schema)) {
    error(
      "",
      `The schema has to be an object.${typeof schema === "string" ? " Give JSON to JSON.parse first." : ""}`
    );
    return;
  }

  const known = knownNames();
  const types = [...knownFieldTypes(), ...customTypes.map(show)];
  const pathOfField = new Map<string, string>();
  const fieldsById = new Map<string, Node>();
  const passwordIds = new Set<string>();
  const idsWithDefault = new Set<string>();
  const stepsIds: string[] = [];

  const checkNames = (node: unknown, path: string, allowed: string[]) => {
    if (!isObject(node)) return;
    for (const name of Object.keys(node)) {
      if (
        allowed.includes(name) ||
        /^(on[A-Z]|data-|aria-)/.test(name) ||
        isIgnored(name, node[name])
      )
        continue;
      const suggestion = closest(name, allowed);
      if (suggestion)
        warn(
          path ? `${path}.${name}` : name,
          `"${name}" has no effect. Did you mean "${suggestion}"?`
        );
    }
  };

  const checkDependsOn = (node: Node, path: string) =>
    [node.dependsOn]
      .flat()
      .forEach((id) => checkReference(id, `${path}.dependsOn`));

  /** A stored function asks for a value that it never gets. */
  const checkHidden = (func: unknown, { dependsOn }: Node, path: string) => {
    if (!markerOf(func)?.$fn) return;
    for (const id of [dependsOn].flat())
      if (passwordIds.has(show(id)))
        error(
          `${path}.dependsOn`,
          `A stored function can't read the password "${show(id)}", so it fails. Use equalTo or notEqualTo to compare passwords.`
        );
  };

  const checkReference = (id: unknown, path: string, report = error) => {
    if (!pathOfField.has(show(id)))
      report(path, `There is no field "${show(id)}".`);
  };

  const checkAttributes = (node: unknown, path: string) => {
    if (!isObject(node)) return;
    if ("dangerouslySetInnerHTML" in node)
      error(
        `${path}.dangerouslySetInnerHTML`,
        "Raw HTML is not rendered. Use a content field."
      );
    for (const name of Object.keys(node))
      if (isIgnored(name, node[name]))
        warn(`${path}.${name}`, `"${name}" is ignored in a schema.`);
  };

  const checkStyle = (value: unknown, path: string) => {
    if (value && !asStyle(value))
      warn(
        path,
        "It is ignored: styles have to be an object of CSS properties."
      );
  };

  const checkNode = (value: unknown, path: string) => {
    if (!isComputed(value) && asNode(value) !== value)
      error(path, "An object can't be shown; use text.");
  };

  const checkPattern = (pattern: unknown, path: string) => {
    if (pattern === undefined) return;
    try {
      new RegExp(pattern as string);
    } catch (e) {
      error(path, `Not a regular expression: ${(e as Error).message}`);
    }
  };

  // What the limits of the built-in rules have to be.
  const limits = new Map<string, "number" | "date">([
    ["min", "number"],
    ["max", "number"],
    ["minLength", "number"],
    ["maxLength", "number"],
    ["minItems", "number"],
    ["maxItems", "number"],
    ["multipleOf", "number"],
    ["minDate", "date"],
    ["maxDate", "date"],
  ]);
  const withLimits = ["length", "number", "date", "array"];

  /** The rules that no value of such a field can pass, or that always pass. */
  const misfitsOf = ({ type, options, dynamicOptions }: Node): string[] => {
    const forText = ["email", "url", "password"];
    if (
      type === "multiSelect" ||
      (type === "checkbox" && (options || dynamicOptions))
    )
      return [
        "length",
        "number",
        "date",
        "pattern",
        "equalTo",
        "notEqualTo",
        ...forText,
      ];
    if (type === "number") return ["array", ...forText];
    if (type === "date") return ["array", "number", ...forText];
    return ["file", "gridview"].includes(type) ? [] : ["array"];
  };

  /** The name of the built-in rule that checks it, if no rule of the app does. */
  const kindOf = (rule: Node): string | undefined => {
    const strategy = validationEngine.strategyFor(rule);
    return Object.keys(builtIn).find((name) => builtIn[name] === strategy);
  };

  /** Whether it is `{{fieldId}}` and nothing else, after a check of the id. */
  const checkPlaceholder = (value: unknown, path: string, field: Node) => {
    const id =
      typeof value === "string" && /^\{\{([^{}]+)\}\}$/.exec(value)?.[1];
    if (!id) return false;
    if (id === field.fieldId)
      error(path, `"${id}" is this field itself. Use the id of another one.`);
    else checkReference(id, path);
    return id;
  };

  const checkLimit = (rule: Node, name: string, path: string, field: Node) => {
    const limit = rule[name];
    const id = checkPlaceholder(limit, path, field);
    if (id) {
      if (passwordIds.has(id) && !rule.message)
        warn(
          path,
          `The built-in message shows the limit, here the value of the password field "${id}". Give the rule a message.`
        );
      return;
    }
    const isDate = limits.get(name) === "date";
    // Numbers in a text work too.
    const isValid =
      (["number", "string"].includes(typeof limit) &&
        String(limit).trim() !== "" &&
        !Number.isNaN(isDate ? new Date(limit).getTime() : +limit)) ||
      (isDate && limit instanceof Date);
    if (!isValid)
      error(
        path,
        `It has to be ${isDate ? "a date" : "a number"}, or "{{fieldId}}" for the value of another field.`
      );
    else if (name === "multipleOf" && !(+limit > 0))
      error(path, "It has to be greater than 0.");
  };

  const checkRule = (rule: unknown, path: string, field: Node) => {
    if (!isObject(rule)) {
      error(path, "A validation rule has to be an object.");
      return;
    }
    if (customTypes.includes(rule.type)) return;
    checkNames(rule, path, known.rule);
    if (!validationEngine.strategyFor(rule)?.validate)
      error(
        path,
        rule.type
          ? `Unknown validation type "${show(rule.type)}"; the rule is skipped.`
          : "The rule checks nothing."
      );
    checkPattern(rule.pattern, `${path}.pattern`);
    checkPattern(rule.specialCharsPattern, `${path}.specialCharsPattern`);
    if (typeof rule.equalTo === "string" && rule.equalTo.startsWith("{{")) {
      const id = rule.equalTo.replace(/[{}]/g, "");
      if (id === field.fieldId)
        error(
          `${path}.equalTo`,
          `"${id}" is this field itself. Use the id of another one.`
        );
      else checkReference(id, `${path}.equalTo`);
    }

    const { when, dependsOn, ...plain } = rule;
    const kind = kindOf(plain);
    if (!kind) {
      if (
        validationEngine.strategyFor(plain) &&
        isObject(when) &&
        ["condition", "and", "or", "not"].some((key) => key in when)
      )
        warn(
          `${path}.when`,
          '"when" is given to the rule of your app, which has to evaluate it itself.'
        );
      return;
    }

    if (when !== undefined) checkCondition(when, `${path}.when`, "when");
    if (dependsOn !== undefined) {
      checkHidden(rule.custom, rule, path);
      if (kind !== "custom")
        warn(
          `${path}.dependsOn`,
          'It has no effect: only a "custom" function gets other values.'
        );
      checkDependsOn(rule, path);
    }
    if (kind === "required" && when !== undefined && !field.required)
      warn(
        path,
        `An empty field is not checked, so the rule has no effect. Give "required" of the field the condition.`
      );

    const kinds: Record<string, string> = {
      ...ruleKinds,
      integer: "number",
      multipleOf: "number",
    };
    const ignored = Object.keys(kinds).filter(
      (name) =>
        rule[name] !== undefined &&
        kinds[name] !== kind &&
        !(kind === "password" && name === "minLength") &&
        // Switched off, unless it is a value to compare with.
        (rule[name] !== false || /equalTo$/i.test(name))
    );
    if (ignored.length) {
      // The new ones never had an effect here, so no existing form relies on
      // the rest of such a rule.
      const report = ignored.some((name) =>
        ["integer", "multipleOf", "notEqualTo"].includes(name)
      )
        ? error
        : warn;
      report(
        path,
        `A rule checks one kind: this one checks only "${kind}", and ${ignored.map((name) => `"${name}"`).join(" and ")} ${ignored.length > 1 ? "have" : "has"} no effect. Write a rule for each.`
      );
    }
    if (rule.integer !== undefined && typeof rule.integer !== "boolean")
      error(`${path}.integer`, "It has to be true or false.");
    if (kind === "notEqualTo")
      checkPlaceholder(rule.notEqualTo, `${path}.notEqualTo`, field);

    for (const [name, value] of Object.entries(plain)) {
      if (value === undefined || name === "equalTo" || name === "notEqualTo")
        continue;
      if (limits.has(name) && withLimits.includes(kind))
        checkLimit(rule, name, `${path}.${name}`, field);
      else if (
        typeof value === "string" &&
        placeholdersOf(value).some((id) => pathOfField.has(id))
      )
        warn(
          `${path}.${name}`,
          "A placeholder is not filled in here, only in the limits of length, number, date and array rules, and in equalTo and notEqualTo."
        );
    }

    const { type } = field;
    if (isCustomType(type)) return;
    if (
      [
        "group",
        "container",
        "multiStep",
        "stepper",
        "spacer",
        "content",
        "button",
      ].includes(type)
    )
      warn(path, `A "${type}" field has no value, so the rule has no effect.`);
    else if (types.includes(type) && misfitsOf(field).includes(kind))
      error(
        path,
        `The rule "${kind}" does not fit the values of a "${type}" field.`
      );
  };

  // What happens if it can't be told whether a condition holds.
  const IF_UNCLEAR: Record<string, string> = {
    visibility: "the field is always shown",
    required: "the field is always required",
    disabled: "the field is never disabled",
    stepLocked: "the step is always locked",
    "options.submit.disabled": "the form can never be submitted",
    when: "the rule always applies",
    if: "the actions end there",
  };

  const checkCondition = (
    condition: unknown,
    path: string,
    name: string,
    isWhole = true,
    count = { left: MAX_CONDITIONS },
    checkIds = checkDependsOn
  ) => {
    const consequence = `if the result depends on it, ${IF_UNCLEAR[name]}`;
    if (--count.left < 0) {
      if (count.left === -1)
        error(
          path,
          `The condition is too large, or contains itself; ${consequence}.`
        );
      return;
    }
    if (!isObject(condition)) {
      error(path, `A condition has to be an object; ${consequence}.`);
      return;
    }

    const operators = ["and", "or", "not"].filter((key) => key in condition);
    const missing = ["dependsOn", "condition", "value"].filter(
      (key) => !(key in condition)
    );
    if (operators.length) {
      const isSingle = !missing.length;
      const ignored = isSingle
        ? operators
        : ["dependsOn", "condition", "value"].filter((key) => key in condition);
      if (!isSingle && operators.length > 1)
        error(
          path,
          `One object can't hold ${operators.join(" and ")}: nest them; ${consequence}.`
        );
      else if (ignored.length)
        warn(
          path,
          `${ignored.join(" and ")} ${ignored.length > 1 ? "have" : "has"} no effect next to ${isSingle ? "a single condition" : operators[0]}.`
        );
      if (!isSingle) {
        for (const key of operators) {
          const parts = condition[key];
          if (key === "not")
            checkCondition(parts, `${path}.not`, name, false, count, checkIds);
          else if (!Array.isArray(parts) || !parts.length)
            error(
              `${path}.${key}`,
              `"${key}" needs a list of conditions; ${consequence}.`
            );
          else
            parts.forEach((part, i) =>
              checkCondition(
                part,
                `${path}.${key}[${i}]`,
                name,
                false,
                count,
                checkIds
              )
            );
        }
        return;
      }
    }

    if (missing.length)
      error(
        path,
        `Without ${missing.join(" and ")} ${isWhole ? IF_UNCLEAR[name] : `it is no condition; ${consequence}`}.`
      );
    else if (!known.condition.includes(condition.condition))
      error(
        `${path}.condition`,
        `Unknown condition "${show(condition.condition)}"; ${
          !isWhole
            ? consequence
            : name === "visibility"
              ? "the field is never shown"
              : IF_UNCLEAR[name]
        }.`
      );
    // checkField looks at the ones directly in a prop, computed ones included.
    if (
      (!isWhole || name.includes(".") || ["when", "if"].includes(name)) &&
      condition.dependsOn
    )
      checkIds(condition, path);
  };

  const checkFlag = (value: unknown, path: string, name: string) => {
    if (value && typeof value === "object" && !isComputed(value))
      checkCondition(value, path, name);
  };

  const checkDebounce = (value: unknown, path: string) => {
    if (value !== undefined && !(typeof value === "number" && value >= 0))
      warn(path, "It is ignored: it has to be a number of milliseconds.");
  };

  const checkStatus = (status: unknown, path: string) => {
    if (!isObject(status)) return;
    checkNames(status, path, known.status);
    for (const name of known.status) checkNode(status[name], `${path}.${name}`);
  };

  const checkDynamicOptions = (config: unknown, path: string) => {
    if (!isObject(config)) return;
    checkNames(config, path, known.dynamicOptions);
    checkNames(config.pagination, `${path}.pagination`, known.pagination);
    checkStatus(config.status, `${path}.status`);
    if (config.pagination?.metadataPath)
      warn(
        `${path}.pagination.metadataPath`,
        '"metadataPath" has no effect. Set maxPage to limit the pages.'
      );

    const checkSent = (id: unknown, sentPath: string) => {
      if (typeof id !== "string")
        error(sentPath, "A parameter has to be the id of a field, as text.");
      else if (passwordIds.has(id))
        warn(
          sentPath,
          `The value of the password field "${id}" is never sent.`
        );
      else checkReference(id, sentPath, warn);
    };
    if (isObject(config.params))
      for (const [name, id] of Object.entries(config.params))
        checkSent(id, `${path}.params.${name}`);

    const { endpoint } = config;
    if (typeof endpoint !== "string" || !endpoint) {
      error(`${path}.endpoint`, "The endpoint is missing.");
      return;
    }
    placeholdersOf(endpoint).forEach((id) => checkSent(id, `${path}.endpoint`));
    if (endpoint.startsWith("{{"))
      warn(
        `${path}.endpoint`,
        "The address is taken from what the user types."
      );
    else if (leavesSite(endpoint, schema.baseUrl))
      warn(
        `${path}.endpoint`,
        "The request goes to another site. Set allowedOrigins to limit where requests can go."
      );
  };

  /** The name in `{{name}}`, or in the `dependsOn` of an `if`. */
  const checkSource = (id: string, path: string, hasAnswer: boolean) => {
    if (id === "$status" || /^\$response(\.|$)/.test(id)) {
      if (!hasAnswer)
        error(
          path,
          `"${id}" is only there in onSuccess and onError, after an answer.`
        );
    } else if (passwordIds.has(id))
      error(path, `The value of the password field "${id}" is never used.`);
    else checkReference(id, path);
  };

  /** Data with placeholders, as in a body or in `set`. */
  const checkTemplate = (root: unknown, path: string, hasAnswer: boolean) => {
    // Grows meanwhile: a recursion could be too deep for some JSON.
    const parts: [unknown, string][] = [[root, path]];
    const seen = new Set<unknown>();
    for (const [part, at] of parts) {
      if (typeof part === "string") {
        const rest = part.replace(PLACEHOLDER, (_, id) => {
          checkSource(id.trim(), at, hasAnswer);
          return "";
        });
        if (rest.includes("{{"))
          warn(at, "The placeholder is not closed, so it is not filled in.");
      } else if (typeof part === "function")
        error(at, "Only data can be used here. Compute it in run.");
      else if (part && typeof part === "object" && !seen.has(part)) {
        seen.add(part);
        for (const [key, value] of Object.entries(part))
          parts.push([
            value,
            Array.isArray(part) ? `${at}[${key}]` : `${at}.${key}`,
          ]);
      }
    }
  };

  const checkRequest = (request: unknown, path: string, hasAnswer: boolean) => {
    if (!isObject(request)) {
      error(path, "The request has to be an object.");
      return;
    }
    checkNames(request, path, known.request);
    const { endpoint, method, query, headers, loadingText } = request;

    if (typeof endpoint !== "string" || !endpoint)
      error(`${path}.endpoint`, "The endpoint is missing.");
    else {
      checkTemplate(endpoint, `${path}.endpoint`, hasAnswer);
      const address = withBaseUrl(
        endpoint,
        typeof schema.baseUrl === "string" ? schema.baseUrl : undefined
      );
      const { href, origin } =
        typeof location === "object" && /^http/.test(location.origin)
          ? location
          : { href: "http://page.invalid/", origin: "http://page.invalid" };
      const site = () => {
        try {
          return `${new URL(address.replace(PLACEHOLDER, "y"), href).origin}/`;
        } catch {
          return "";
        }
      };
      const { problem } = checkAddress(
        address,
        () => "y",
        { allowedEndpoints: allowedEndpoints ?? [site()] },
        { base: href, origin }
      );
      if (problem)
        error(`${path}.endpoint`, `The request is refused: ${problem}.`);
    }

    const verb = method === undefined ? "GET" : show(method).toUpperCase();
    if (!METHODS.includes(verb))
      error(
        `${path}.method`,
        `The request is refused: its method has to be one of ${METHODS.join(", ")}.`
      );
    else if (verb === "GET" && request.body !== undefined)
      error(
        `${path}.body`,
        "The request is refused: with GET it has no body. Use query, or another method."
      );
    checkTemplate(request.body, `${path}.body`, hasAnswer);
    if (query !== undefined && !isObject(query))
      error(`${path}.query`, "The query has to be an object.");
    else checkTemplate(query, `${path}.query`, hasAnswer);
    if (isObject(headers))
      for (const [name, value] of Object.entries(headers)) {
        const problem = problemWithHeader(name, value);
        if (problem)
          error(
            `${path}.headers.${name}`,
            `The request is refused. ${problem}`
          );
      }
    for (const name of ["delay", "timeout"]) {
      const value = request[name];
      if (value === undefined) continue;
      if (!(typeof value === "number" && value >= 0))
        warn(
          `${path}.${name}`,
          "It is ignored: it has to be a number of milliseconds."
        );
      else if (value > 30_000)
        warn(`${path}.${name}`, "It is never longer than 30,000 milliseconds.");
    }
    if (loadingText !== undefined && typeof loadingText !== "string")
      warn(`${path}.loadingText`, "It is ignored: it has to be text.");
  };

  const checkAction = (action: unknown, path: string, hasAnswer: boolean) => {
    if (!isObject(action)) {
      error(path, "An action has to be an object.");
      return;
    }
    const isIn = (name: string) => action[name] !== undefined;
    for (const name of Object.keys(action))
      if (!known.action.includes(name)) {
        const suggestion = closest(name, known.action);
        error(
          `${path}.${name}`,
          `There is no action "${name}", so nothing in this object happens.` +
            (suggestion ? ` Did you mean "${suggestion}"?` : "")
        );
      }
    for (const [names, needed] of [
      [["onSuccess", "onError"], "request"],
      [["then", "else"], "if"],
    ] as const)
      for (const name of names)
        if (isIn(name) && !isIn(needed))
          error(
            `${path}.${name}`,
            `It needs "${needed}" beside it, so nothing in this object happens.`
          );

    for (const name of ["set", "setOptions"] as const) {
      const targets = action[name];
      if (targets == null) continue;
      if (!isObject(targets)) {
        error(`${path}.${name}`, "It has to be an object with field ids.");
        continue;
      }
      for (const [id, value] of Object.entries(targets)) {
        const at = `${path}.${name}.${id}`;
        checkReference(id, at);
        checkTemplate(value, at, hasAnswer);
        const field = fieldsById.get(id);
        if (name === "set" || !field) continue;
        if (
          isCustomType(field.type) ||
          !CHOICE_FIELD_TYPES.includes(field.type)
        )
          error(at, `A "${show(field.type)}" field has no options.`);
        else if (field.dynamicOptions)
          error(at, "Its own dynamicOptions would replace them.");
      }
    }

    const { message, tone, run } = action;
    if (message != null && typeof message !== "string")
      error(`${path}.message`, "A message has to be text.");
    checkTemplate(message, `${path}.message`, hasAnswer);
    if (tone !== undefined && !["info", "success", "error"].includes(tone))
      warn(
        `${path}.tone`,
        `It can't be "${show(tone)}", so "info" is used. Use info, success or error.`
      );
    if (run != null && typeof run !== "function")
      error(`${path}.run`, "It has to be a function.");
    if (isIn("if"))
      checkCondition(
        action.if,
        `${path}.if`,
        "if",
        true,
        undefined,
        ({ dependsOn }, at) =>
          [dependsOn]
            .flat()
            .forEach((id) =>
              checkSource(show(id), `${at}.dependsOn`, hasAnswer)
            )
      );
    if (isIn("request"))
      checkRequest(action.request, `${path}.request`, hasAnswer);
  };

  const checkEvents = (field: Node, path: string) => {
    const { events, type } = field;
    if (!isObject(events)) return;
    // With whether an answer came before. Grows meanwhile.
    const lists = new Map<unknown, [path: string, hasAnswer: boolean]>();
    for (const [name, handler] of Object.entries(events)) {
      const at = `${path}.${name}`;
      if (handler == null) continue;
      const isKnown = known.event.includes(name);
      const suggestion = known.event.includes(`onCustom${name.slice(2)}`)
        ? `onCustom${name.slice(2)}`
        : closest(name, known.event);
      const special = Object.values(EVENTS_OF).flat().includes(name);
      if (!isCustomType(type)) {
        if (!isKnown)
          warn(
            at,
            `There is no event "${name}".` +
              (suggestion ? ` Did you mean "${suggestion}"?` : "")
          );
        else if (
          types.includes(type) &&
          (ONLY_EVENTS_OF[type]
            ? !ONLY_EVENTS_OF[type].includes(name)
            : (special && !EVENTS_OF[type]?.includes(name)) ||
              (type === "button" && name === "onCustomChange"))
        )
          warn(at, `A "${type}" field never has this event.`);
      }
      if (typeof handler === "function") continue;
      if (typeof handler !== "object")
        error(at, "It has to be a function, an action or a list of actions.");
      else lists.set(handler, [at, false]);
    }
    lists.forEach(([at, hasAnswer], actions) =>
      [actions].flat().forEach((action, i) => {
        const actionPath = Array.isArray(actions) ? `${at}[${i}]` : at;
        if (action == null) return;
        checkAction(action, actionPath, hasAnswer);
        if (!isObject(action)) return;
        for (const name of ["onSuccess", "onError", "then", "else"])
          if (action[name] != null && !lists.has(action[name]))
            lists.set(action[name], [
              `${actionPath}.${name}`,
              hasAnswer || name.startsWith("on"),
            ]);
      })
    );
  };

  // Where the first multiStep field is, and whether the current field is in one.
  let stepsPath: string | undefined;
  let isInStep = false;
  const stepLists = new Set<unknown>();
  const checkSteps = (field: Node, path: string) => {
    if (stepsPath !== undefined)
      error(
        path,
        `A form can have only one "multiStep" field, and ${stepsPath} is one.`
      );
    stepsPath ??= path;
    stepLists.add(field.fields);
    if (
      field.initialStep !== undefined &&
      !listOf(field.fields).some((step) => step?.fieldId === field.initialStep)
    )
      error(
        `${path}.initialStep`,
        `There is no step "${show(field.initialStep)}"; the first open one is shown.`
      );
    if (field.fields === undefined || field.fields?.length === 0)
      error(`${path}.fields`, "There are no steps.");
    listOf(field.fields).forEach((step, i) => {
      if (
        isObject(step) &&
        !["group", "container"].includes(step.type) &&
        !isCustomType(step.type) &&
        !Array.isArray(step.fields)
      )
        error(
          `${path}.fields[${i}]`,
          "A step has to be a group or container with fields."
        );
    });
    if (typeof field.progressText === "string")
      placeholdersOf(field.progressText).forEach((name) => {
        if (!["current", "total", "label"].includes(name))
          warn(
            `${path}.progressText`,
            `"{{${name}}}" is shown as it is. Use {{current}}, {{total}} or {{label}}.`
          );
      });
  };

  // A condition does not hold for a value that was never entered, so a lock
  // that asks for another value than this one starts open.
  const checkStartsOpen = (
    condition: unknown,
    path: string,
    count = { left: MAX_CONDITIONS }
  ) => {
    if (!isObject(condition) || --count.left < 0) return;
    const { dependsOn, condition: operator } = condition;
    const opposite = /^not_(equals|in|contains)$/.exec(show(operator))?.[1];
    if (opposite && typeof dependsOn === "string") {
      if (!idsWithDefault.has(dependsOn))
        warn(
          path,
          `The step is not locked as long as "${dependsOn}" has no value. To lock it from the start, use { not: { dependsOn, condition: "${opposite}", value } }.`
        );
      return;
    }
    for (const key of ["and", "or"])
      listOf(condition[key]).forEach((part, i) =>
        checkStartsOpen(part, `${path}.${key}[${i}]`, count)
      );
  };

  // Once the user has left the step, it can't be opened to correct the value.
  const checkOwnFields = (
    condition: unknown,
    stepPath: string,
    path: string,
    count = { left: MAX_CONDITIONS }
  ) => {
    if (!isObject(condition) || --count.left < 0) return;
    for (const id of [condition.dependsOn].flat())
      if (pathOfField.get(show(id))?.startsWith(`${stepPath}.`))
        warn(
          `${path}.dependsOn`,
          `"${show(id)}" is in the step that it locks. While the step is locked, it can't be opened to change the value. Use a field outside it.`
        );
    for (const key of ["and", "or", "not"])
      [condition[key]]
        .flat()
        .forEach((part, i) =>
          checkOwnFields(
            part,
            stepPath,
            key === "not" ? `${path}.not` : `${path}.${key}[${i}]`,
            count
          )
        );
  };

  const checkLock = (lock: unknown, stepPath: string) => {
    const path = `${stepPath}.stepLocked`;
    if (lock === true)
      warn(path, "The step is locked until the app changes the schema.");
    else if (lock && !isObject(lock) && !isComputed(lock))
      error(
        path,
        `It has to be true, false or a condition; ${IF_UNCLEAR.stepLocked}.`
      );
    checkOwnFields(lock, stepPath, path);
    if (isComputed(lock)) return;
    checkFlag(lock, path, "stepLocked");
    checkStartsOpen(lock, path);
  };

  const checkStepper = (field: Node, path: string) => {
    if (!stepsIds.length)
      error(path, 'It shows nothing without a "multiStep" field.');
    else if (field.for !== undefined && !stepsIds.includes(field.for))
      error(
        `${path}.for`,
        `"${show(field.for)}" is no "multiStep" field, so nothing is shown.`
      );
    const choices: Record<string, string[]> = {
      variant: ["numbers", "dots", "bar", "tabs"],
      orientation: ["horizontal", "vertical"],
      allow: ["visited", "none", "any"],
    };
    for (const [name, allowed] of Object.entries(choices))
      if (field[name] !== undefined && !allowed.includes(field[name]))
        error(
          `${path}.${name}`,
          `It can't be "${show(field[name])}", so "${allowed[0]}" is used. Use ${allowed.join(", ")}.`
        );
  };

  const checkImage = ({ src, alt, width, height }: Node, path: string) => {
    if (src == null) return;
    const at = `${path}.src`;
    // Browsers skip these characters.
    const address =
      typeof src === "string" ? src.replace(/^[\0- ]+|[\t\n\r]/g, "") : "";
    if (!address)
      error(
        at,
        "No image is shown: the address has to be text. It can't be computed."
      );
    else if (placeholdersOf(address).length)
      error(at, "An address of an image takes no placeholders.");
    else if (
      /^[a-z][a-z\d+.-]*:/i.test(address) &&
      !/^(https?:|blob:|data:image\/)/i.test(address)
    )
      error(
        at,
        "No image is shown: use an address with http or https, a relative one or a data:image/ one."
      );
    if (alt === undefined)
      warn(
        `${path}.alt`,
        'Say what the image shows, for people who can\'t see it, or use "" if it only decorates.'
      );
    else if (typeof alt !== "string")
      error(`${path}.alt`, "It has to be text.");
    for (const [name, size] of Object.entries({ width, height }))
      if (size !== undefined && !/^\d+(\.\d+)?%?$/.test(show(size)))
        warn(
          `${path}.${name}`,
          "It has to be a number of pixels or a percentage. For other units, use styles."
        );
  };

  const checkIcons = ({ type, icons }: Node, path: string) => {
    if (icons == null) return;
    const allowed = ICONS_OF[type];
    if (!allowed) {
      warn(
        path,
        `"icons" has no effect in a "${show(type)}" field.${type === "button" ? ' Use "icon".' : ""}`
      );
      return;
    }
    if (!isObject(icons)) {
      error(path, `It has to be an object with ${allowed.join(", ")}.`);
      return;
    }
    for (const [name, icon] of Object.entries(icons))
      if (!allowed.includes(name))
        warn(
          `${path}.${name}`,
          `A "${type}" field has no such icon. Use ${allowed.join(", ")}.`
        );
      else if (asNode(icon) !== icon)
        error(
          `${path}.${name}`,
          "An icon has to be text, a React element or a component."
        );
  };

  const isCustomType = (type: string) =>
    customTypes.includes(type) || isRegisteredField(type);

  const checkField = (field: Node, path: string) => {
    const { fieldId, type } = field;
    const isCustom = isCustomType(type);
    const isParent = !isCustom && (type === "group" || type === "container");
    const hasSteps = !isCustom && type === "multiStep";

    if (typeof fieldId !== "string" || !fieldId)
      error(
        `${path}.fieldId`,
        fieldId === undefined || fieldId === ""
          ? "The field has no fieldId."
          : "The fieldId has to be text."
      );
    else if (pathOfField.get(fieldId) !== path)
      error(
        `${path}.fieldId`,
        `"${fieldId}" is already the id of ${pathOfField.get(fieldId)}.`
      );

    if (typeof type !== "string" || !type)
      error(`${path}.type`, "The field has no type.");
    else if (!types.includes(type)) {
      const suggestion = closest(type, types);
      error(
        `${path}.type`,
        `Unknown field type "${type}"; the field is not rendered.` +
          (suggestion ? ` Did you mean "${suggestion}"?` : "")
      );
    }

    if (!isCustom) {
      // A component in `as` can take props of its own.
      if (!field.as || typeof field.as === "string")
        checkNames(field, path, known.field);
      if (["group", "container", "spacer", "content"].includes(type)) {
        const hasChildren =
          isParent ||
          (field.content ?? field.children) != null ||
          (type === "content" && !!field.src);
        if (field.as && !isAllowedElement(field.as, hasChildren))
          error(
            `${path}.as`,
            `"as" can't be ${show(field.as)}; a div is used instead.`
          );
      }
      if (
        CHOICE_FIELD_TYPES.includes(type) &&
        field.options !== undefined &&
        !isComputed(field.options)
      ) {
        if (!Array.isArray(field.options))
          error(`${path}.options`, "The options have to be a list.");
        listOf(field.options).forEach((option, i) => {
          if (
            typeof option !== "string" &&
            !(isObject(option) && "value" in option)
          )
            error(
              `${path}.options[${i}]`,
              "An option has to be text or an object with value and label."
            );
          checkAttributes(option, `${path}.options[${i}]`);
          checkStyle(option?.style, `${path}.options[${i}].style`);
          checkNode(option?.label, `${path}.options[${i}].label`);
        });
      }
      if (type === "content") checkImage(field, path);
      checkIcons(field, `${path}.icons`);
      if (hasSteps) checkSteps(field, path);
      if (type === "stepper") checkStepper(field, path);
      if (isInStep && type === "button" && field.buttonType === "submit")
        warn(
          `${path}.buttonType`,
          'In a step, this button does the same as "Next", which the steps show themselves.'
        );
      checkDynamicOptions(field.dynamicOptions, `${path}.dynamicOptions`);
      for (const name of NODES)
        if (name !== "description" || !field.descriptionComponent)
          checkNode(field[name], `${path}.${name}`);
      checkAttributes(field, path);
      for (const name of Object.keys(field))
        if (/(^style|[sS]tyles)$/.test(name))
          checkStyle(field[name], `${path}.${name}`);
      for (const name of WITHOUT_EFFECT)
        if (field[name])
          warn(
            `${path}.${name}`,
            `"${name}" has no effect. Upload the file in onSubmit or onUpload.`
          );
      if (type === "file" && field.storageFormat === "remoteUrl")
        warn(
          `${path}.storageFormat`,
          'Nothing is uploaded: "remoteUrl" stores the chosen file, like "file".'
        );
    }

    if (isObject(field.itemsParentAttributes))
      for (const [id, attributes] of Object.entries(
        field.itemsParentAttributes
      )) {
        const attributesPath = `${path}.itemsParentAttributes.${id}`;
        checkAttributes(attributes, attributesPath);
        checkStyle((attributes as Node)?.style, `${attributesPath}.style`);
      }

    for (const [name, value] of Object.entries(field)) {
      if (!isObject(value)) continue;
      if ("fn" in value && typeof value.fn !== "function")
        error(`${path}.${name}.fn`, "A computed value needs a function.");
      if ("fn" in value && value.isAsync)
        warn(
          `${path}.${name}.isAsync`,
          '"isAsync" has no effect: a promise is ignored, so return the value itself.'
        );
      if (value.dependsOn) checkDependsOn(value, `${path}.${name}`);
      checkHidden(value.fn, value, `${path}.${name}`);
    }
    for (const name of ["visibility", "required", "disabled"])
      checkFlag(field[name], `${path}.${name}`, name);
    checkEvents(field, `${path}.events`);
    if (stepLists.has(parents[parents.length - 1]))
      checkLock(field.stepLocked, path);
    else if (!isCustom && field.stepLocked !== undefined)
      warn(
        `${path}.stepLocked`,
        'It has no effect: only a step, directly in the fields of a "multiStep" field, can be locked.'
      );
    checkDebounce(field.debounce, `${path}.debounce`);

    if (field.validation !== undefined && !isComputed(field.validation)) {
      if (!Array.isArray(field.validation))
        error(
          `${path}.validation`,
          "The validation has to be a list of rules."
        );
      listOf(field.validation).forEach((rule, i) =>
        checkRule(rule, `${path}.validation[${i}]`, field)
      );
    }

    if (isParent || field.fields !== undefined) {
      const wasInStep = isInStep;
      isInStep ||= hasSteps;
      checkFields(field.fields, `${path}.fields`);
      isInStep = wasInStep;
    }
  };

  // The lists of fields around the current one.
  const parents: unknown[] = [];
  const isTooDeep = (fields: unknown) =>
    parents.length >= MAX_DEPTH || parents.includes(fields);

  const checkFields = (fields: unknown, path: string) => {
    if (!Array.isArray(fields)) error(path, "The fields have to be a list.");
    else if (isTooDeep(fields)) {
      error(path, "The fields are nested too deeply, or contain themselves.");
      return;
    }
    parents.push(fields);
    listOf(fields).forEach((field, i) => {
      if (isObject(field)) checkField(field, `${path}[${i}]`);
      else error(`${path}[${i}]`, "A field has to be an object.");
    });
    parents.pop();
  };

  // First, because a field can refer to one further down.
  const collectIds = (fields: unknown, path: string) => {
    if (isTooDeep(fields)) return;
    parents.push(fields);
    listOf(fields).forEach((field, i) => {
      if (!isObject(field)) return;
      const fieldPath = `${path}[${i}]`;
      const id = show(field.fieldId);
      if (id === "$$typeof" || id === "__proto__")
        error(
          `${fieldPath}.fieldId`,
          `"${id}" can't be the id of a field. The values of the form can't be read with it.`
        );
      if (!pathOfField.has(id)) {
        pathOfField.set(id, fieldPath);
        fieldsById.set(id, field);
      }
      if (field.type === "password") passwordIds.add(id);
      if (field._defaultValue != null) idsWithDefault.add(id);
      if (field.type === "multiStep" && !isCustomType("multiStep"))
        stepsIds.push(id);
      collectIds(field.fields, `${fieldPath}.fields`);
    });
    parents.pop();
  };

  if (typeof schema.formId !== "string" || !schema.formId)
    error("formId", "The schema has no formId.");
  checkNames(schema, "", known.schema);
  checkNames(schema.options, "options", known.options);
  const theme = schema.options?.theme;
  if (isObject(theme?.components))
    for (const [name, control] of Object.entries(theme.components))
      if (!isAllowedControl(name, control))
        error(
          `options.theme.components.${name}`,
          `${show(control)} can't replace a control. Use a component, or FormThemeProvider.`
        );
  if (theme?.mergeClassNames && typeof theme.mergeClassNames !== "function")
    error("options.theme.mergeClassNames", "It has to be a function.");
  const { submit, layout } = schema.options ?? {};
  checkNames(submit, "options.submit", known.submit);
  checkStyle(submit?.styles, "options.submit.styles");
  checkStyle(submit?.containerStyles, "options.submit.containerStyles");
  checkStyle(layout?.layoutConfig, "options.layout.layoutConfig");
  checkDebounce(schema.options?.debounce, "options.debounce");
  checkStatus(
    schema.options?.dynamicOptionsStatus,
    "options.dynamicOptionsStatus"
  );
  collectIds(schema.fields, "fields");
  checkFields(schema.fields, "fields");

  const submitDisabled = "options.submit.disabled";
  if (isObject(submit?.disabled) && "fn" in submit.disabled) {
    if (typeof submit.disabled.fn !== "function")
      error(`${submitDisabled}.fn`, "A computed value needs a function.");
    if (submit.disabled.dependsOn)
      checkDependsOn(submit.disabled, submitDisabled);
  }
  checkFlag(submit?.disabled, submitDisabled, submitDisabled);
};

/**
 * Finds what is wrong with a schema before it is rendered, e.g. one that was
 * written by a language model or came from a server. Works without a DOM and
 * never throws. An empty list means that nothing was found, not that the
 * schema is safe.
 */
export const validateSchema = (
  schema: unknown,
  options?: ValidateSchemaOptions
): SchemaIssue[] => {
  const issues: SchemaIssue[] = [];
  try {
    // With functions in the places of stored ones, like the app has it.
    const bound = copyData(schema);
    const report = (path: string, message: string) =>
      issues.push({ severity: "error", path, message });
    const names = options?.hostNames;
    const parse = options?.parseSchema;
    const functions = new Set<string>();
    bindMarkers(bound, {
      bindFunction: (_text, _marker, { path }) => {
        functions.add(`${path}.$fn`);
        return () => undefined;
      },
      findHost: (name) =>
        !Array.isArray(names) || names.includes(name)
          ? () => undefined
          : undefined,
      report,
    });
    if (functions.size)
      if (parse)
        parse(schema as object, {
          // The rest is reported above, where the names of the app are known.
          onProblem: (path, message) => {
            if (functions.has(path)) report(path, message);
          },
        });
      else
        issues.push({
          severity: "warning",
          path: [...functions][0],
          message: `The texts of stored functions are not checked (${functions.size} in this schema). Pass parseSchema as an option to check them: validateSchema(schema, { parseSchema }).`,
        });
    for (const path of strayMarkers(bound))
      report(path, "{ $fn } and { $host } mean nothing here.");
    check(
      bound,
      listOf(options?.customTypes),
      issues,
      options?.allowedEndpoints
    );
  } catch (e) {
    // e.g. a getter of the schema that throws
    issues.push({
      severity: "error",
      path: "",
      message: `The schema can't be checked: ${show(e)}`,
    });
  }
  return issues;
};
