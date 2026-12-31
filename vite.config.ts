/// <reference types="vitest" />
import { readFile } from "fs/promises";
import path from "path";
import { defineConfig, Plugin, transformWithEsbuild } from "vite";
import viteCompression from "vite-plugin-compression";
import dts from "vite-plugin-dts";
import { peerDependencies } from "./package.json";

const inLayer = (css: string | Uint8Array) => `@layer react-forminate{${css}}`;

// Ships the default styles a second time inside a cascade layer, for apps
// (Tailwind v4 ones, say) whose own layers should be able to override them.
const layeredCss = (): Plugin => ({
  name: "layered-css",
  enforce: "post", // after Vite has emitted the stylesheet
  generateBundle(_, bundle) {
    for (const asset of Object.values(bundle)) {
      if (asset.type === "asset" && asset.fileName.endsWith(".css"))
        this.emitFile({
          type: "asset",
          fileName: "layered.css",
          source: inLayer(asset.source),
        });
    }
  },
});

// Styles that an app imports itself, both ways as well. If a component imported
// them, Vite would add them to the main stylesheet, which every form loads.
const separateCss = (name: string, file: string): Plugin => ({
  name: "separate-css",
  enforce: "post",
  async generateBundle() {
    const { code } = await transformWithEsbuild(
      await readFile(path.resolve(__dirname, file), "utf8"),
      file,
      { loader: "css", minify: true, sourcemap: false }
    );
    const emit = (fileName: string, source: string) =>
      this.emitFile({ type: "asset", fileName, source });
    emit(`${name}.css`, code);
    emit(`${name}-layered.css`, inLayer(code));
  },
});

const output = (format: "es" | "cjs", chunkFileNames: string) => ({
  format,
  // Without a hash, which a file in a versioned package has no use for: Vite
  // apps carry the name of each chunk in their own bundle.
  chunkFileNames,
  // Next.js App Router: importable from server components.
  banner: '"use client";',
  // Shared by code that is loaded on demand, validateSchema among it. Without a
  // chunk of their own they would end up in the entry, which every form loads.
  // They must not import anything of the package, or that moves as well.
  manualChunks: (id: string) =>
    /\/(safeElement|requestAccess|useDebouncedCallback)\.ts$/.exec(id)?.[1],
});

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"), // ✅ add alias for "@/"
    },
  },
  build: {
    target: "es2020",
    lib: {
      entry: "./src/index.ts", // Specifies the entry point for building the library.
      name: "react-forminate", // Sets the name of the generated library.
      // The package is an ES module, so Node reads CommonJS only from .cjs files.
      fileName: (format) => (format === "cjs" ? "index.cjs" : "index.es.js"),
    },
    rollupOptions: {
      // react/jsx-runtime included, or CommonJS consumers get a second copy.
      external: Object.keys(peerDependencies).map(
        (name) => new RegExp(`^${name}(/.*)?$`)
      ),
      output: [output("cjs", "[name].cjs"), output("es", "[name].js")],
    },
    sourcemap: false, // Generates source maps for debugging if it is true.
    emptyOutDir: true, // Clears the output directory before building.
    minify: "esbuild",
    modulePreload: {
      polyfill: false, // Disables polyfilling for module preloading.
    },
  },
  plugins: [
    layeredCss(),
    separateCss("extras", "src/components/Fields/extras.css"),
    dts(),
    viteCompression({
      algorithm: "gzip",
      ext: ".gz",
      threshold: 1024, // Compress assets larger than 10KB
      deleteOriginFile: false, // Keep original files
    }),
    viteCompression({
      algorithm: "brotliCompress",
      ext: ".br",
      threshold: 1024,
    }),
  ], // Uses the 'vite-plugin-dts' plugin for generating TypeScript declaration files (d.ts).
  test: {
    globals: true,
    environment: "jsdom",
    // The example forms, which the tests check, import the package by name and
    // have a React of their own.
    alias: [
      {
        find: /^react-forminate$/,
        replacement: path.resolve(__dirname, "src/index.ts"),
      },
      {
        find: /^(react|react-dom)(\/.*)?$/,
        replacement: path.resolve(__dirname, "node_modules/$1$2"),
      },
    ],
    setupFiles: "./setupTests.ts",
    exclude: ["**/node_modules/**", "playground/**", "**/src/**/*", "**/src/*"],
  },
  css: {
    modules: {
      localsConvention: "camelCase", // or 'dashes' depending on your preference
    },
  },
});
