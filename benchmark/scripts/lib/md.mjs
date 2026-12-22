// A deliberately small Markdown → HTML converter for the report's own Markdown (root-cause.md, narrative.md and
// generated text). Supports: ATX headings, paragraphs, - / * / 1. lists (one level of nesting by indentation),
// fenced code, pipe tables, blockquotes, inline `code`, **bold**, *em*, [links](url), <details>/<summary> blocks
// passed through, and HTML comments (dropped). Everything else is escaped, never passed through as HTML.

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export function inline(text) {
  const parts = [];
  // split out code spans first so their content is not formatted
  text.split(/(`[^`]+`)/g).forEach((chunk, i) => {
    if (i % 2 === 1) {
      parts.push(`<code>${esc(chunk.slice(1, -1))}</code>`);
      return;
    }
    let s = esc(chunk);
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, href) => {
      const safe = /^(https?:|#|\.{0,2}\/|[\w-]+(\.[\w-]+)*(\/|$|#))/.test(href) ? href : "#";
      return `<a href="${safe}">${t}</a>`;
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/(^|[^*\w])\*([^*\s][^*]*)\*(?![*\w])/g, "$1<em>$2</em>");
    parts.push(s);
  });
  return parts.join("");
}

export function stripComments(md) {
  return md.replace(/<!--[\s\S]*?-->/g, "");
}

export function mdToHtml(md) {
  const lines = stripComments(md).replace(/\r\n?/g, "\n").split("\n");
  const out = [];
  let i = 0;
  const isBlank = (l) => /^\s*$/.test(l);
  const isList = (l) => /^\s*([-*]|\d+\.)\s+/.test(l);
  const isTableRow = (l) => /^\s*\|.*\|\s*$/.test(l);
  while (i < lines.length) {
    const line = lines[i];
    if (isBlank(line)) {
      i++;
      continue;
    }
    const fence = /^```(\w*)/.exec(line);
    if (fence) {
      const buf = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
      i++;
      out.push(`<pre><code>${esc(buf.join("\n"))}</code></pre>`);
      continue;
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) {
      const level = h[1].length;
      const id = h[2].toLowerCase().replace(/[^\w]+/g, "-").replace(/^-|-$/g, "");
      out.push(`<h${level} id="${id}">${inline(h[2])}</h${level}>`);
      i++;
      continue;
    }
    if (/^\s*<\/?(details|summary)/.test(line)) {
      // trusted structural tags emitted by the generator itself
      out.push(line.replace(/<summary>(.*)<\/summary>/, (_, t) => `<summary>${inline(t)}</summary>`));
      i++;
      continue;
    }
    if (isTableRow(line) && i + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
      const cells = (l) => l.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
      const head = cells(line);
      i += 2;
      const rows = [];
      while (i < lines.length && isTableRow(lines[i])) rows.push(cells(lines[i++]));
      out.push(
        `<div class="table-wrap"><table><thead><tr>${head.map((c) => `<th scope="col">${inline(c)}</th>`).join("")}</tr></thead><tbody>${rows
          .map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`)
          .join("")}</tbody></table></div>`
      );
      continue;
    }
    if (/^>\s?/.test(line)) {
      const buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ""));
      out.push(`<blockquote>${mdToHtml(buf.join("\n"))}</blockquote>`);
      continue;
    }
    if (isList(line)) {
      const baseIndent = line.match(/^\s*/)[0].length;
      const ordered = /^\s*\d+\./.test(line);
      const items = [];
      while (i < lines.length && !isBlank(lines[i])) {
        const l = lines[i];
        const indent = l.match(/^\s*/)[0].length;
        if (isList(l) && indent === baseIndent) {
          items.push({ text: l.replace(/^\s*([-*]|\d+\.)\s+/, ""), sub: [] });
        } else if (items.length) {
          if (isList(l) && indent > baseIndent) items.at(-1).sub.push(l.slice(baseIndent + 2));
          else if (items.at(-1).sub.length) items.at(-1).sub.push(l.slice(baseIndent + 2));
          else items.at(-1).text += ` ${l.trim()}`;
        }
        i++;
        // a blank line followed by an indented continuation stays in the list
        if (i < lines.length && isBlank(lines[i]) && i + 1 < lines.length && isList(lines[i + 1])) {
          const nextIndent = lines[i + 1].match(/^\s*/)[0].length;
          if (nextIndent >= baseIndent) i++;
        }
      }
      const tag = ordered ? "ol" : "ul";
      out.push(
        `<${tag}>${items.map((it) => `<li>${inline(it.text)}${it.sub.length ? mdToHtml(it.sub.join("\n")) : ""}</li>`).join("")}</${tag}>`
      );
      continue;
    }
    const buf = [];
    while (
      i < lines.length &&
      !isBlank(lines[i]) &&
      !/^(#{1,6}\s|```|>)/.test(lines[i]) &&
      !isList(lines[i]) &&
      !isTableRow(lines[i]) &&
      !/^\s*<\/?(details|summary)/.test(lines[i])
    ) {
      buf.push(lines[i++].trim());
    }
    out.push(`<p>${inline(buf.join(" "))}</p>`);
  }
  return out.join("\n");
}
