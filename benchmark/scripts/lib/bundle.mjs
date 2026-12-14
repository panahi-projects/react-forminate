// Bundle cost from the files a cold load actually requested, measured on disk (deterministic),
// not from the wire (vite preview gzips on the fly at its own level).
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

const cache = new Map();

export function fileSize(distDir, urlPath) {
  const file = path.join(distDir, decodeURIComponent(urlPath));
  if (cache.has(file)) return cache.get(file);
  let res = null;
  if (existsSync(file)) {
    const buf = readFileSync(file);
    res = { raw: buf.length, gzip: gzipSync(buf, { level: 9 }).length };
  }
  cache.set(file, res);
  return res;
}

export function sumSizes(distDir, paths) {
  let raw = 0;
  let gzip = 0;
  const missing = [];
  for (const p of paths) {
    const s = fileSize(distDir, p);
    if (!s) missing.push(p);
    else {
      raw += s.raw;
      gzip += s.gzip;
    }
  }
  return { files: paths.length, raw, gzip, missing };
}

/** Map of served path (`/assets/x.js`) to the source module(s) it was built from, from Vite's manifest. */
export function readManifest(distDir) {
  const file = path.join(distDir, ".vite/manifest.json");
  if (!existsSync(file)) return null;
  const manifest = JSON.parse(readFileSync(file, "utf8"));
  const byPath = new Map();
  for (const [key, entry] of Object.entries(manifest)) {
    const add = (f) => {
      const p = `/${f}`;
      if (!byPath.has(p)) byPath.set(p, []);
      byPath.get(p).push(entry.src ?? key);
    };
    add(entry.file);
    for (const c of entry.css ?? []) add(c);
  }
  return byPath;
}

export const isFormSource = (src) => /^src\/forms\//.test(src);
