import { ChildrenType, FormTheme } from "@/types";
import { sameShape, shallowEqual } from "@/utils/globalUtils";
import { createContext, useContext, useMemo, useRef } from "react";

const NO_THEME: FormTheme = {};
const FormThemeContext = createContext(NO_THEME);

export const useFormTheme = (): FormTheme => useContext(FormThemeContext);

const sameTheme = (a: FormTheme, b: FormTheme) =>
  // Two functions are the same only if they are identical.
  a.mergeClassNames === b.mergeClassNames &&
  shallowEqual(a.components ?? {}, b.components ?? {}) &&
  sameShape({ ...a, components: 0 }, { ...b, components: 0 });

const mergeThemes = (outer: FormTheme, inner: FormTheme): FormTheme => {
  const fields = { ...outer.fields };
  for (const type in inner.fields)
    fields[type] = { ...fields[type], ...inner.fields[type] };
  return {
    ...outer,
    ...inner,
    classNames: { ...outer.classNames, ...inner.classNames },
    components: { ...outer.components, ...inner.components },
    fields,
  };
};

/**
 * Styles every form below it. A form's own `options.theme`, or a nested
 * provider, replaces the parts it sets.
 */
export const FormThemeProvider = ({
  theme = NO_THEME,
  children,
}: {
  theme?: FormTheme;
  children: ChildrenType;
}) => {
  const outer = useFormTheme();
  // A theme written inline must not re-render every field each time.
  const ref = useRef(theme);
  if (!sameTheme(ref.current, theme)) ref.current = theme;
  const own = ref.current;
  const merged = useMemo(
    () => (own === NO_THEME ? outer : mergeThemes(outer, own)),
    [outer, own]
  );
  return (
    <FormThemeContext.Provider value={merged}>
      {children}
    </FormThemeContext.Provider>
  );
};
