import react from "@vitejs/plugin-react";
import path from "node:path";
import { defineConfig } from "vite";

const libRoot = path.resolve(__dirname, "..");

// Two builds of the same app, differing only in which react-forminate they bundle:
//   default (`vite build`)       → this repo's built package (../dist), i.e. the next release
//   npm     (`vite build --mode npm`) → the published 1.1.0-beta.15 from npm
// React Hook Form and Formik come from npm in both builds.
const forminateAliases = (mode: string) =>
  mode === "npm"
    ? [
        { find: /^react-forminate$/, replacement: "react-forminate-npm" },
        {
          find: /^react-forminate\/style\.css$/,
          replacement: "react-forminate-npm/dist/react-forminate.css",
        },
      ]
    : [
        {
          find: /^react-forminate$/,
          replacement: path.join(libRoot, "dist/index.es.js"),
        },
        {
          find: /^react-forminate\/style\.css$/,
          replacement: path.join(libRoot, "dist/react-forminate.css"),
        },
      ];

// <React.Profiler> only reports commits in a production build when react-dom is its profiling
// build, so every `react-dom/client` import (both builds, dev and prod) goes to
// `react-dom/profiling`, which exports the same client API. All variants pay the same small
// profiling overhead; see README.md.
const profilingAlias = { find: /^react-dom\/client$/, replacement: "react-dom/profiling" };

export default defineConfig(({ mode }) => ({
  cacheDir: path.join(__dirname, `node_modules/.vite-${mode}`),
  plugins: [react()],
  define: {
    "import.meta.env.FORMINATE_BUILD": JSON.stringify(
      mode === "npm" ? "npm-1.1.0-beta.15" : "local-dist"
    ),
  },
  resolve: {
    alias: [...forminateAliases(mode), profilingAlias],
    // The library folder has its own node_modules/react; force a single copy.
    dedupe: ["react", "react-dom"],
  },
  build: {
    outDir: mode === "npm" ? "dist-npm" : "dist",
    // .vite/manifest.json maps chunks back to source modules; scripts/bench.mjs uses it to label
    // the files counted in the bundle-cost numbers. The page never requests it.
    manifest: true,
  },
  server: { port: 5300, fs: { allow: [libRoot] } },
}));
