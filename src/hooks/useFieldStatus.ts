import { ComponentType, useEffect, useState } from "react";

export type FieldStatusModule = { default: ComponentType<{ field: any }> };

export const loadOptionsStatus = () =>
  import("@/components/OptionsStatus/OptionsStatus");
export const loadEventActions = () => import("@/eventActions");

/**
 * What tells the state of a field below it, once it is loaded: of its
 * `dynamicOptions`, or of the actions of its events. It is imported right away,
 * not when there is something to tell: a request that fails may mean that
 * nothing else can be loaded either. The fields work without it too.
 */
export const useFieldStatus = <M extends FieldStatusModule>(
  load: (() => Promise<M>) | false | undefined
) => {
  const [module, setModule] = useState<M>();
  useEffect(() => {
    if (load) load().then(setModule, () => {});
  }, [load]);
  return [load ? module : undefined, setModule] as const;
};
