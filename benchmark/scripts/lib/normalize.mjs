// Normalising what each library passes to onSubmit, so the three can be compared with the spec's
// expected values. Every rule here is a representation difference, not a behaviour difference;
// each one that fires is recorded in `notes` so the report can show it.

const TRUE_LIKE = new Set([true, "on", "true", 1, "1"]);
const FALSE_LIKE = new Set([false, "", "false", 0, "0", null, undefined]);

function isTyped(v, t) {
  return v && typeof v === "object" && !Array.isArray(v) && v.$type === t;
}

function normField(field, raw, notes) {
  const v = isTyped(raw, "undefined") ? undefined : raw;
  switch (field.type) {
    case "checkbox": {
      if (TRUE_LIKE.has(v)) {
        if (v !== true) notes.push(`${field.id}: ${JSON.stringify(v)} read as true`);
        return true;
      }
      if (Array.isArray(v) && v.length === 1 && TRUE_LIKE.has(v[0])) {
        notes.push(`${field.id}: ${JSON.stringify(v)} read as true`);
        return true;
      }
      if (FALSE_LIKE.has(v) || (Array.isArray(v) && v.length === 0)) {
        if (v !== false) notes.push(`${field.id}: ${JSON.stringify(v ?? null)} read as false`);
        return false;
      }
      return v;
    }
    case "checkboxGroup": {
      if (v === undefined || v === null || v === "") {
        if (v !== undefined) notes.push(`${field.id}: ${JSON.stringify(v)} read as []`);
        return [];
      }
      const arr = Array.isArray(v) ? v : [v];
      if (!Array.isArray(v)) notes.push(`${field.id}: scalar ${JSON.stringify(v)} read as [value]`);
      const out = arr.map((x) => String(x)).sort();
      if (arr.some((x, i) => String(x) !== out[i])) notes.push(`${field.id}: order normalised`);
      return out;
    }
    default: {
      if (v === undefined || v === null) {
        notes.push(`${field.id}: ${v === undefined ? "absent/undefined" : "null"} read as ""`);
        return "";
      }
      if (isTyped(v, "Date")) {
        notes.push(`${field.id}: Date object read as its UTC calendar date`);
        return v.iso ? v.iso.slice(0, 10) : "Invalid Date";
      }
      if (typeof v === "number") {
        notes.push(`${field.id}: number read as string`);
        return String(v);
      }
      if (typeof v === "string") {
        const t = v.trim();
        if (t !== v) notes.push(`${field.id}: trimmed`);
        return t;
      }
      return v;
    }
  }
}

/**
 * @returns {{pass: boolean, diffs: Array<{field: string, expected: unknown, actual: unknown, raw: unknown}>,
 *            extraKeys: string[], notes: string[]}}
 */
export function checkValues(raw, formSpec) {
  const notes = [];
  const diffs = [];
  const values = raw && typeof raw === "object" ? raw : {};
  for (const field of formSpec.fields) {
    const expected = formSpec.expected[field.id] ?? (field.type === "checkbox" ? false : field.type === "checkboxGroup" ? [] : "");
    const actual = normField(field, values[field.id], notes);
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      diffs.push({ field: field.id, expected, actual, raw: values[field.id] ?? null });
    }
  }
  const known = new Set(formSpec.fields.map((f) => f.id));
  const extraKeys = Object.keys(values).filter((k) => !known.has(k));
  return { pass: diffs.length === 0, diffs, extraKeys, notes };
}

/** Order-insensitive comparison of visible error texts with the spec's expected messages. */
export function checkErrorTexts(actual, expected) {
  const left = [...actual];
  const missing = [];
  for (const e of expected) {
    const i = left.indexOf(e);
    if (i === -1) missing.push(e);
    else left.splice(i, 1);
  }
  return { pass: missing.length === 0 && left.length === 0, missing, unexpected: left };
}
