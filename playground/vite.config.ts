import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import { mockApi } from "./mock-api";

const libRoot = path.resolve(__dirname, "..");

// "source" (default): import the library straight from ../src for instant HMR.
// "dist" (vite --mode dist): import the built package the way an npm consumer would.
const libraryAliases = (useDist: boolean) =>
  useDist
    ? [
        {
          find: /^react-forminate\/style\.css$/,
          replacement: path.join(libRoot, "dist/react-forminate.css"),
        },
        {
          find: "react-forminate/extras.css",
          replacement: path.join(libRoot, "dist/extras.css"),
        },
      ]
    : [
        // In source mode the components import their own CSS.
        {
          find: /^react-forminate\/style\.css$/,
          replacement: path.join(__dirname, "src/empty.css"),
        },
        // No component imports this one.
        {
          find: "react-forminate/extras.css",
          replacement: path.join(libRoot, "src/components/Fields/extras.css"),
        },
        // The library's own sources use the "@/" alias.
        { find: /^@\//, replacement: path.join(libRoot, "src") + "/" },
      ];

// The entry points of the package that hold CSS.
const styleAliases = [
  { find: "react-forminate/styles.css", file: "react-forminate.css" },
  { find: "react-forminate/layered.css", file: "layered.css" },
].map(({ find, file }) => ({
  find,
  replacement: path.join(libRoot, "dist", file),
}));

// The styling pages always use the built package: the sources import their
// default CSS themselves, and these pages are about choosing which CSS to load.
const resolveLibrary = (useDist: boolean): Plugin => ({
  name: "resolve-library",
  enforce: "pre",
  resolveId(source, importer) {
    if (source !== "react-forminate") return;
    return path.join(
      libRoot,
      useDist || importer?.includes("/src/styling/")
        ? "dist/index.es.js"
        : "src/index.ts"
    );
  },
});

export default defineConfig(({ mode }) => {
  const useDist = mode === "dist";
  return {
    // Separate dep caches so source and dist servers can run side by side.
    cacheDir: path.join(
      __dirname,
      `node_modules/.vite-${useDist ? "dist" : "source"}`
    ),
    plugins: [resolveLibrary(useDist), react(), tailwindcss(), mockApi()],
    define: {
      "import.meta.env.FORMINATE_MODE": JSON.stringify(
        useDist ? "dist" : "source"
      ),
    },
    resolve: {
      alias: [...styleAliases, ...libraryAliases(useDist)],
      // The library folder has its own node_modules/react; force a single copy.
      dedupe: ["react", "react-dom"],
    },
    build: {
      rollupOptions: {
        input: ["index.html", "styling.html"].map((file) =>
          path.join(__dirname, file)
        ),
      },
    },
    server: {
      port: 5180,
      fs: { allow: [libRoot] },
    },
  };
});
