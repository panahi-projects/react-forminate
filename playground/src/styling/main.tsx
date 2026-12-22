import { createRoot } from "react-dom/client";
import type { ComponentType } from "react";

// Each approach loads its own global CSS, so the page shows one at a time.
const pages = import.meta.glob<{ default: ComponentType }>([
  "./*.tsx",
  "!./main.tsx",
]);
const id = new URLSearchParams(window.location.search).get("demo");

pages[`./${id}.tsx`]?.().then(({ default: Page }) => {
  createRoot(document.getElementById("root")!).render(<Page />);
});
