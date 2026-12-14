// Descriptive statistics and the comparison rule used throughout the report.

/** Linear interpolation between closest ranks (R type 7, numpy default). */
export function quantile(sorted, q) {
  if (sorted.length === 0) return null;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

const r3 = (x) => (x === null || x === undefined || !Number.isFinite(x) ? x : Math.round(x * 1000) / 1000);

export function summarize(values) {
  const v = values.filter((x) => typeof x === "number" && Number.isFinite(x)).sort((a, b) => a - b);
  const n = v.length;
  if (n === 0) return { n: 0 };
  const mean = v.reduce((s, x) => s + x, 0) / n;
  const sd = n > 1 ? Math.sqrt(v.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1)) : 0;
  return {
    n,
    median: r3(quantile(v, 0.5)),
    p25: r3(quantile(v, 0.25)),
    p75: r3(quantile(v, 0.75)),
    p95: r3(quantile(v, 0.95)),
    min: r3(v[0]),
    max: r3(v[n - 1]),
    mean: r3(mean),
    sd: r3(sd),
    // Coefficient of variation, sd / mean. Null when the mean is 0 (e.g. "0 commits" every run).
    cv: mean !== 0 ? r3(sd / Math.abs(mean)) : null,
  };
}

export const MIN_N_FOR_VERDICT = 5;
export const MEANINGFUL_RATIO = 1.1;

/**
 * A difference is "meaningful" only if the medians differ by more than 10 % AND the interquartile
 * ranges do not overlap. Everything else is "comparable". With fewer than 5 samples on either side
 * there is no verdict at all ("insufficient-data"): quartiles of 2-4 numbers are not a spread.
 * Lower is better for every metric this is applied to.
 */
export function compare(a, b) {
  if (!a?.n || !b?.n) return { verdict: "missing" };
  const lowN = a.n < MIN_N_FOR_VERDICT || b.n < MIN_N_FOR_VERDICT;
  const [lo, hi, loSide] = a.median <= b.median ? [a, b, "a"] : [b, a, "b"];
  const ratio = lo.median > 0 ? hi.median / lo.median : hi.median > 0 ? Infinity : 1;
  const iqrOverlap = !(lo.p75 < hi.p25);
  const big = ratio > MEANINGFUL_RATIO;
  let verdict;
  if (lowN) verdict = "insufficient-data";
  else verdict = big && !iqrOverlap ? "meaningful" : "comparable";
  return {
    verdict,
    lower: loSide,
    ratio: Number.isFinite(ratio) ? r3(ratio) : null,
    medianDiff: r3(hi.median - lo.median),
    iqrOverlap,
  };
}

export function median(values) {
  const v = values.filter((x) => typeof x === "number" && Number.isFinite(x)).sort((a, b) => a - b);
  return quantile(v, 0.5);
}

export function shuffle(arr, rand = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Small seeded PRNG (mulberry32), so a run's variant order can be reproduced from its seed. */
export function seeded(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let x = t;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
