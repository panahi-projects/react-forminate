import { useMemo, type ReactNode } from "react";

// Deliberately small: comments, strings (including template literals), keywords, numbers and JSX
// tag names. Good enough to read a form file; not a parser.
const TOKEN =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\[\s\S])*`)|\b(import|from|export|default|function|return|const|let|var|if|else|type|interface|as|new|true|false|null|undefined|async|await|extends|typeof|satisfies)\b|\b(\d+(?:\.\d+)?)\b|(<\/?[A-Za-z][\w.]*)/g;

const CLASS = ["", "tok-comment", "tok-string", "tok-keyword", "tok-number", "tok-tag"];

function highlight(source: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of source.matchAll(TOKEN)) {
    const start = m.index ?? 0;
    if (start > last) out.push(source.slice(last, start));
    const group = m.findIndex((g, i) => i > 0 && g !== undefined);
    out.push(
      <span key={start} className={CLASS[group]}>
        {m[0]}
      </span>
    );
    last = start + m[0].length;
  }
  if (last < source.length) out.push(source.slice(last));
  return out;
}

export function Code({ source, label }: { source: string; label: string }) {
  const nodes = useMemo(() => highlight(source), [source]);
  return (
    // Focusable so keyboard users can scroll it.
    <pre className="code" tabIndex={0} aria-label={label}>
      <code>{nodes}</code>
    </pre>
  );
}
