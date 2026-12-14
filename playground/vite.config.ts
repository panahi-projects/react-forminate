import react from "@vitejs/plugin-react";
import path from "node:path";
import { defineConfig } from "vite";
import { mockApi } from "./mock-api";

const libRoot = path.resolve(__dirname, "..");

// "source" (default): import the library straight from ../src for instant HMR.
// "dist" (vite --mode dist): import the built package the way an npm consumer would.
const libraryAliases = (useDist: boolean) =>
  useDist
    ? [
        {
          find: /^react-forminate$/,
          replacement: path.join(libRoot, "dist/index.es.js"),
        },
        {
          find: /^react-forminate\/style\.css$/,
          replacement: path.join(libRoot, "dist/react-forminate.css"),
        },
      ]
    : [
        {
          find: /^react-forminate$/,
          replacement: path.join(libRoot, "src/index.ts"),
        },
        // In source mode the components import their own CSS.
        {
          find: /^react-forminate\/style\.css$/,
          replacement: path.join(__dirname, "src/empty.css"),
        },
        // The library's own sources use the "@/" alias.
        { find: /^@\//, replacement: path.join(libRoot, "src") + "/" },
      ];

export default defineConfig(({ mode }) => {
  const useDist = mode === "dist";
  return {
    // Separate dep caches so source and dist servers can run side by side.
    cacheDir: path.join(
      __dirname,
      `node_modules/.vite-${useDist ? "dist" : "source"}`
    ),
    plugins: [react(), mockApi()],
    define: {
      "import.meta.env.FORMINATE_MODE": JSON.stringify(
        useDist ? "dist" : "source"
      ),
    },
    resolve: {
      alias: libraryAliases(useDist),
      // The library folder has its own node_modules/react; force a single copy.
      dedupe: ["react", "react-dom"],
    },
    server: {
      port: 5180,
      fs: { allow: [libRoot] },
    },
  };
});
