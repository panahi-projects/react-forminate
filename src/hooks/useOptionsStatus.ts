import { useEffect, useState } from "react";

type OptionsStatusModule =
  typeof import("@/components/OptionsStatus/OptionsStatus");

/**
 * The components that tell the state of `dynamicOptions`, once they are loaded.
 * They are imported right away, not when there is something to tell: a request
 * that fails may mean that nothing else can be loaded either. The fields work
 * without them too.
 */
export const useOptionsStatus = (isNeeded: boolean) => {
  const [module, setModule] = useState<OptionsStatusModule>();
  useEffect(() => {
    if (isNeeded)
      import("@/components/OptionsStatus/OptionsStatus").then(
        setModule,
        () => {}
      );
  }, [isNeeded]);
  return isNeeded ? module : undefined;
};
