// Plain JS shared by the browser harness/app (through Vite) and scripts/bench.mjs (through Node).
// Types are in shared.d.mts.

/**
 * Non-blank, non-comment lines. A small state machine that knows about strings, template
 * literals, `//` and `/* *\/` comments. A line whose only code is the `{}` left over from a
 * JSX comment (`{/* … *\/}`) counts as a comment line. Regex literals are not parsed; that is
 * fine for these files (the same rule is applied to all three libraries).
 */
export function countLoc(source) {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  let state = "code"; // code | block | sq | dq | tpl
  let loc = 0;
  for (const line of lines) {
    let code = "";
    let hadComment = state === "block";
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      const next = line[i + 1];
      if (state === "block") {
        if (c === "*" && next === "/") {
          state = "code";
          i++;
        }
        continue;
      }
      if (state === "sq" || state === "dq" || state === "tpl") {
        code += c;
        if (c === "\\") {
          code += next ?? "";
          i++;
        } else if (
          (state === "sq" && c === "'") ||
          (state === "dq" && c === '"') ||
          (state === "tpl" && c === "`")
        ) {
          state = "code";
        }
        continue;
      }
      if (c === "/" && next === "/") {
        hadComment = true;
        break;
      }
      if (c === "/" && next === "*") {
        hadComment = true;
        state = "block";
        i++;
        continue;
      }
      if (c === "'") state = "sq";
      else if (c === '"') state = "dq";
      else if (c === "`") state = "tpl";
      code += c;
    }
    // A single-quoted or double-quoted string cannot span lines; recover from bad input.
    if (state === "sq" || state === "dq") state = "code";
    const trimmed = code.replace(/\s+/g, "");
    if (trimmed === "") continue;
    if (hadComment && trimmed === "{}") continue;
    loc++;
  }
  return loc;
}

function fill(template, i) {
  return template.replaceAll("{i}", String(i));
}

/**
 * The spec of one form, with `large` expanded for `n` fields. Returns null for unknown ids.
 */
export function expandForm(spec, formId, n) {
  const form = spec.forms[formId];
  if (!form) return null;
  if (!form.generated) return { ...form, n: undefined };
  const count = n ?? form.defaultN;
  const t = spec.largeTemplate;
  const ids = Array.from({ length: count }, (_, k) => k + 1);
  const mid = Math.max(1, Math.round(count / 2));
  return {
    ...form,
    n: count,
    fields: ids.map((i) => ({ id: fill(t.fieldId, i), label: fill(t.label, i), type: "text" })),
    controls: count,
    emptySubmitErrors: ids.map((i) => fill(t.requiredMessage, i)),
    typingField: fill(t.fieldId, mid),
    fill: ids.map((i) => ({ op: "type", field: fill(t.fieldId, i), value: fill(t.value, i) })),
    expected: Object.fromEntries(ids.map((i) => [fill(t.fieldId, i), fill(t.value, i)])),
  };
}
