import type { Demo } from "./types";

const page = (
  id: string,
  title: string,
  summary: string,
  covers: string[]
): Demo => ({
  id,
  title: `Styling: ${title}`,
  summary,
  covers,
  sourceFile: `styling/${id}`,
  render: () => (
    <iframe
      title={title}
      src={`${import.meta.env.BASE_URL}styling.html?demo=${id}`}
      className="styling-frame"
    />
  ),
});

// The same schema on every page; each runs in its own frame because
// frameworks such as Tailwind and Bootstrap restyle the whole document.
export const stylingDemos: Demo[] = [
  page(
    "design-tokens",
    "Design tokens",
    "The default look, recoloured with CSS variables. No classes needed.",
    ["--rf-* variables", "dark mode"]
  ),
  page(
    "tailwind",
    "Tailwind CSS",
    "Unstyled mode: every class comes from the theme.",
    ["unstyled", "classNames", "mergeClassNames"]
  ),
  page(
    "tailwind-layered",
    "Tailwind on the defaults",
    "Keeps the default styles in a cascade layer and adjusts them with utilities.",
    ["layered.css", "classNames"]
  ),
  page(
    "css-modules",
    "CSS Modules",
    "The classes of a module are named after the parts of the form.",
    ["unstyled", "classNames"]
  ),
  page(
    "bootstrap",
    "Bootstrap",
    "Bootstrap's own form classes, with a different one for select.",
    ["unstyled", "classNames", "fields"]
  ),
  page(
    "shadcn",
    "shadcn/ui",
    "Components in place of the native controls, and a Radix select as a field type.",
    ["components", "registerField", "FormThemeProvider"]
  ),
  page("mui", "Material UI", "MUI components, with Emotion around the form.", [
    "components",
    "registerField",
    "CSS-in-JS",
  ]),
];
