import { ReactNode, useMemo, useState, useSyncExternalStore } from "react";
import { FormRegistryContext } from "./FormRegistryContext";
import {
  createFormRegistry,
  FormRegistry,
  FormRegistryStoreContext,
  ownProvider,
} from "./formStore";

const RegistryProvider = ownProvider(FormRegistryContext);

// Keeps the public context current. Its children are the same elements on
// every change, so only components that read the context render again.
const PublicRegistry = ({
  registry,
  children,
}: {
  registry: FormRegistry;
  children: ReactNode;
}) => {
  const forms = useSyncExternalStore(
    registry.subscribe,
    registry.getForms,
    registry.getForms
  );
  const value = useMemo(
    () => ({
      forms,
      registerForm: registry.registerForm,
      unregisterForm: registry.unregisterForm,
    }),
    [forms, registry]
  );
  return <RegistryProvider value={value}>{children}</RegistryProvider>;
};

export const FormRegistryProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [registry] = useState(createFormRegistry);
  return (
    <FormRegistryStoreContext.Provider value={registry}>
      <PublicRegistry registry={registry}>{children}</PublicRegistry>
    </FormRegistryStoreContext.Provider>
  );
};
