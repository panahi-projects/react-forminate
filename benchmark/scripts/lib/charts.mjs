// Static SVG charts for the report. No dependencies. Styling follows the dataviz method: thin bars (<= 24 px) with
// a 4 px rounded data end and a square baseline, a 2 px surface gap between adjacent bars, hairline solid grid,
// text in text inks (never the series colour), values at bar tips, IQR whiskers in the secondary ink, a legend for
// >= 2 series, and a <title> on every bar for hover. Colours are CSS custom properties, so the same SVG follows the
// page's light/dark theme inline, and carries its own copy of the theme when written to a file.

export const THEME_CSS = `
.viz {
  --surface: #ffffff; --ink: #191919; --ink-2: #666666; --grid: #e7e7e7; --axis: #c2c2c2;
  --s1: #257de0; --s2: #f47230; --s3: #00b894; --s4: #f2a600;
}
@media (prefers-color-scheme: dark) {
  .viz {
    --surface: #191919; --ink: #efefef; --ink-2: #9c9c9c; --grid: #303030; --axis: #474747;
    --s1: #338ced; --s2: #e76624; --s3: #00a888; --s4: #d28e05;
  }
}
.viz text { font-family: system-ui, -apple-system, "Segoe UI", sans-serif; fill: var(--ink); }
.viz .t-title { font-size: 14px; font-weight: 600; }
.viz .t-sub, .viz .t-axis, .viz .t-legend, .viz .t-row { fill: var(--ink-2); font-size: 11px; }
.viz .t-row { fill: var(--ink); font-size: 12px; }
.viz .t-val { font-size: 11px; font-variant-numeric: tabular-nums; }
.viz .t-axis { font-variant-numeric: tabular-nums; }
.viz .t-panel { fill: var(--ink-2); font-size: 12px; font-weight: 600; }
.viz .bg { fill: var(--surface); }
.viz .grid { stroke: var(--grid); stroke-width: 1; }
.viz .base { stroke: var(--axis); stroke-width: 1; }
.viz .whisk { stroke: var(--ink-2); stroke-width: 1.5; }
.viz .ref { stroke: var(--ink-2); stroke-width: 1.5; stroke-dasharray: 6 4; }
.viz .s1 { fill: var(--s1); } .viz .s2 { fill: var(--s2); } .viz .s3 { fill: var(--s3); } .viz .s4 { fill: var(--s4); }
.viz .bar:hover { opacity: 0.8; }
`;

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function fmt(v, unit = "") {
  if (v === null || v === undefined || !Number.isFinite(v)) return "–";
  const a = Math.abs(v);
  let s;
  if (unit === "×") s = a >= 10 ? v.toFixed(1) : v.toFixed(2);
  else if (a >= 1000) s = Math.round(v).toLocaleString("en-US");
  else if (a >= 100) s = v.toFixed(0);
  else if (a >= 10) s = v.toFixed(1);
  else if (a === 0) s = "0";
  else s = v.toFixed(a < 1 ? 2 : 1);
  return unit === "×" ? `${s}×` : unit ? `${s} ${unit}` : s;
}

function niceStep(max, target = 5) {
  if (!(max > 0)) return 1;
  const raw = max / target;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
}

const textW = (s, size = 11) => String(s).length * size * 0.56;

const fixed = (v, d) => v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
/** Axis tick: as many decimals as the step has. */
const tick = (t, step) => fixed(t, Math.min(3, (String(Number(step.toPrecision(6))).split(".")[1] ?? "").length));
/** One number of decimals for every value label in a panel, from its scale. */
const panelDecimals = (domain) => (domain >= 1000 ? 0 : domain >= 10 ? 1 : 2);

/** Bar path: square at the baseline (x0), 4 px rounded at the data end. */
function barPath(x0, y, w, h, r = 4) {
  if (w <= 0) return "";
  const rr = Math.min(r, w, h / 2);
  return `M${x0},${y}h${w - rr}a${rr},${rr} 0 0 1 ${rr},${rr}v${h - 2 * rr}a${rr},${rr} 0 0 1 ${-rr},${rr}h${-(w - rr)}z`;
}

function legend(series, x, y, maxW) {
  let cx = x;
  let cy = y;
  const out = [];
  for (const s of series) {
    const w = 12 + 6 + textW(s.label, 11) + 18;
    if (cx + w > x + maxW && cx > x) {
      cx = x;
      cy += 18;
    }
    out.push(`<rect class="${s.cls}" x="${cx}" y="${cy - 9}" width="12" height="10" rx="2"/>`);
    out.push(`<text class="t-legend" x="${cx + 18}" y="${cy}">${esc(s.label)}</text>`);
    cx += w;
  }
  return { svg: out.join(""), bottom: cy + 8 };
}

function wrap(inner, width, height, { standalone, title }) {
  const style = standalone ? `<style>${THEME_CSS}</style>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" class="viz" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${esc(title)}">${style}<rect class="bg" x="0" y="0" width="${width}" height="${height}" rx="8"/>${inner}</svg>`;
}

/**
 * Grouped horizontal bars: one group per row label (form), one bar per series (variant), with optional IQR
 * whiskers and the median at the tip. When groups differ by more than `splitRatio` in scale, the groups listed in
 * `splitKeys` go to a second panel with its own axis (titled as such), instead of squashing the rest.
 */
export function groupedBars({
  title,
  subtitle,
  unit,
  series,
  groups,
  whiskers = true,
  splitKeys = [],
  splitRatio = 8,
  width = 760,
  decimals,
  standalone = false,
}) {
  const padL = 16;
  const labelW = 96;
  const barH = 10;
  const gap = 2;
  const groupGap = 14;
  const valueRoom = 92;
  const plotX = padL + labelW;
  const plotW = width - plotX - valueRoom - 16;

  const groupMax = (g) => Math.max(0, ...g.items.map((i) => Math.max(i.value ?? 0, whiskers ? i.p75 ?? 0 : 0)));
  const main = groups.filter((g) => !splitKeys.includes(g.key));
  const second = groups.filter((g) => splitKeys.includes(g.key));
  const mainMax = Math.max(0, ...main.map(groupMax));
  const secondMax = Math.max(0, ...second.map(groupMax));
  const split = second.length > 0 && main.length > 0 && secondMax > mainMax * splitRatio;
  const panels = split
    ? [
        { title: "Regular forms", groups: main },
        { title: "Large forms (own scale)", groups: second },
      ]
    : [{ title: null, groups }];

  const out = [];
  let y = 26;
  out.push(`<text class="t-title" x="${padL}" y="${y}">${esc(title)}</text>`);
  for (const line of [subtitle].flat().filter(Boolean)) {
    y += 16;
    out.push(`<text class="t-sub" x="${padL}" y="${y}">${esc(line)}</text>`);
  }
  y += 22;
  const lg = legend(series, padL, y, width - 2 * padL);
  out.push(lg.svg);
  y = lg.bottom + 14;

  for (const panel of panels) {
    if (panel.title) {
      out.push(`<text class="t-panel" x="${padL}" y="${y + 4}">${esc(panel.title)}</text>`);
      y += 16;
    }
    const max = Math.max(...panel.groups.map(groupMax), 0) || 1;
    const step = niceStep(max);
    const domain = Math.ceil(max / step) * step;
    const dec = decimals ?? panelDecimals(domain);
    const sx = (v) => plotX + (Math.max(0, v) / domain) * plotW;
    const groupH = series.length * (barH + gap) - gap;
    const plotTop = y;
    const plotH = panel.groups.length * (groupH + groupGap) - groupGap;
    // grid + ticks
    for (let t = 0; t <= domain + 1e-9; t += step) {
      const x = sx(t);
      out.push(`<line class="${t === 0 ? "base" : "grid"}" x1="${x}" y1="${plotTop - 4}" x2="${x}" y2="${plotTop + plotH + 4}"/>`);
      out.push(`<text class="t-axis" x="${x}" y="${plotTop + plotH + 18}" text-anchor="middle">${esc(tick(t, step))}</text>`);
    }
    out.push(`<text class="t-axis" x="${plotX + plotW}" y="${plotTop + plotH + 32}" text-anchor="end">${esc(unit)}</text>`);
    panel.groups.forEach((g, gi) => {
      const gy = plotTop + gi * (groupH + groupGap);
      out.push(`<text class="t-row" x="${plotX - 10}" y="${gy + groupH / 2 + 4}" text-anchor="end">${esc(g.label)}</text>`);
      series.forEach((s, si) => {
        const item = g.items.find((i) => i.series === s.key);
        const by = gy + si * (barH + gap);
        if (!item || item.value === null || item.value === undefined || !Number.isFinite(item.value)) {
          const why = item?.status ?? "no data";
          out.push(`<text class="t-val" x="${plotX + 4}" y="${by + barH - 1}">${esc(`${s.label}: ${why}`)}</text>`);
          return;
        }
        const x1 = sx(item.value);
        const tip = `${s.label} · ${g.label}: ${fmt(item.value, unit)}${item.p25 !== undefined ? ` (IQR ${fmt(item.p25)}–${fmt(item.p75)}, n=${item.n}${item.cv !== null && item.cv !== undefined ? `, CV ${Math.round(item.cv * 100)}%` : ""})` : ""}`;
        out.push(`<g class="bar"><title>${esc(tip)}</title><path class="${s.cls}" d="${barPath(plotX, by, x1 - plotX, barH)}"/>`);
        // invisible hit area, taller than the bar
        out.push(`<rect x="${plotX}" y="${by - 1}" width="${Math.max(x1 - plotX, 24)}" height="${barH + 2}" fill="transparent"/>`);
        let end = x1;
        if (whiskers && Number.isFinite(item.p25) && Number.isFinite(item.p75) && item.p75 > item.p25) {
          const a = sx(item.p25);
          const b = sx(item.p75);
          const cy = by + barH / 2;
          out.push(`<line class="whisk" x1="${a}" y1="${cy}" x2="${b}" y2="${cy}"/><line class="whisk" x1="${a}" y1="${by + 1}" x2="${a}" y2="${by + barH - 1}"/><line class="whisk" x1="${b}" y1="${by + 1}" x2="${b}" y2="${by + barH - 1}"/>`);
          end = Math.max(end, b);
        }
        const label = `${fixed(item.value, dec)}${item.flag ?? ""}`;
        out.push(`<text class="t-val" x="${end + 5}" y="${by + barH - 1}">${esc(label)}</text></g>`);
      });
    });
    y = plotTop + plotH + 44;
  }
  const height = y;
  return wrap(out.join(""), width, height, { standalone, title });
}

/**
 * One bar per series (variant) for a single number each, e.g. the geometric-mean ratio of a metric group.
 * Draws a dashed reference line at `ref` (1.0 = best) with its name.
 */
export function simpleBars({ title, subtitle, unit, rows, ref, refLabel, width = 420, standalone = false }) {
  const padL = 16;
  const labelW = Math.max(120, ...rows.map((r) => textW(r.label, 12))) + 12;
  const barH = 14;
  const rowGap = 10;
  const valueRoom = 64;
  const plotX = padL + labelW;
  const plotW = width - plotX - valueRoom - 12;
  const out = [];
  let y = 24;
  out.push(`<text class="t-title" x="${padL}" y="${y}">${esc(title)}</text>`);
  for (const line of [subtitle].flat().filter(Boolean)) {
    y += 16;
    out.push(`<text class="t-sub" x="${padL}" y="${y}">${esc(line)}</text>`);
  }
  y += ref !== undefined ? 32 : 18;
  const max = Math.max(ref ?? 0, ...rows.map((r) => (Number.isFinite(r.value) ? r.value : 0))) || 1;
  const step = niceStep(max, 4);
  const domain = Math.ceil(max / step) * step;
  const sx = (v) => plotX + (Math.max(0, v) / domain) * plotW;
  const plotTop = y;
  const plotH = rows.length * (barH + rowGap) - rowGap;
  for (let t = 0; t <= domain + 1e-9; t += step) {
    const x = sx(t);
    out.push(`<line class="${t === 0 ? "base" : "grid"}" x1="${x}" y1="${plotTop - 4}" x2="${x}" y2="${plotTop + plotH + 4}"/>`);
    out.push(`<text class="t-axis" x="${x}" y="${plotTop + plotH + 18}" text-anchor="middle">${esc(tick(t, step))}</text>`);
  }
  rows.forEach((r, i) => {
    const by = plotTop + i * (barH + rowGap);
    out.push(`<text class="t-row" x="${plotX - 8}" y="${by + barH - 2}" text-anchor="end">${esc(r.label)}</text>`);
    if (!Number.isFinite(r.value)) {
      out.push(`<text class="t-val" x="${plotX + 4}" y="${by + barH - 2}">${esc(r.status ?? "no data")}</text>`);
      return;
    }
    const x1 = sx(r.value);
    out.push(`<g class="bar"><title>${esc(`${r.label}: ${fmt(r.value, unit)}${r.note ? ` · ${r.note}` : ""}`)}</title><path class="${r.cls}" d="${barPath(plotX, by, x1 - plotX, barH)}"/><rect x="${plotX}" y="${by - 2}" width="${Math.max(x1 - plotX, 24)}" height="${barH + 4}" fill="transparent"/><text class="t-val" x="${x1 + 5}" y="${by + barH - 2}">${esc(fmt(r.value, unit))}</text></g>`);
  });
  if (ref !== undefined) {
    const x = sx(ref);
    out.push(`<line class="ref" x1="${x}" y1="${plotTop - 8}" x2="${x}" y2="${plotTop + plotH + 4}"/>`);
    out.push(`<text class="t-axis" x="${x + 4}" y="${plotTop - 10}">${esc(refLabel ?? "")}</text>`);
  }
  const height = plotTop + plotH + 30;
  return wrap(out.join(""), width, height, { standalone, title });
}
