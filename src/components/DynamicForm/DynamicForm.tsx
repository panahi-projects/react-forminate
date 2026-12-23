//External libraries & tools import
import { useContext, useMemo } from "react";

//Global internal imports
import {
  FormContext,
  FormProvider as DefaultFormProvider,
  FormThemeProvider,
} from "@/context";
import {
  AllowedOriginsContext,
  FormStoreContext,
  warnUnusedOrigins,
} from "@/context/formStore";
import { useOverridableFormStore } from "@/hooks/formStoreHooks";
import { DynamicFormType } from "@/types";
import { withValidFields } from "@/utils";

//Relative internal import
import FormContent from "./FormContent";
import { schemaTheme } from "./schemaTheme";

// A provider can wrap FormProvider and override its public contexts, e.g. to
// intercept setValue or to add server errors. The form below follows them.
const OverridableStore = ({ children }: { children: React.ReactNode }) => (
  <FormStoreContext.Provider value={useOverridableFormStore()}>
    {children}
  </FormStoreContext.Provider>
);

const DynamicForm: React.FC<DynamicFormType> = ({
  formId,
  formData: givenFormData,
  onSubmit,
  isLoading = false,
  customProvider,
  allowedOrigins,
}) => {
  const formData = useMemo(
    () => withValidFields(givenFormData, true),
    [givenFormData]
  );
  const existingContext = useContext(FormContext);
  const Provider = customProvider || DefaultFormProvider; // Use the custom provider if available

  const { layout } = formData.options ?? {};
  const theme = schemaTheme(formData.options?.theme);
  // A form's own layout wins over the `fields` classes of the app's theme.
  const formTheme =
    layout && !theme?.classNames?.fields
      ? { ...theme, classNames: { ...theme?.classNames, fields: "" } }
      : theme;

  const content = (
    <FormThemeProvider theme={formTheme}>
      <FormContent
        formId={formId}
        formData={formData}
        onSubmit={onSubmit}
        isLoading={isLoading}
      />
    </FormThemeProvider>
  );

  if (existingContext) {
    if (allowedOrigins) warnUnusedOrigins();
    return <OverridableStore>{content}</OverridableStore>;
  }
  // In a context, so that it also reaches a FormProvider inside customProvider.
  return (
    <AllowedOriginsContext.Provider value={allowedOrigins}>
      <Provider formSchema={formData} formId={formId}>
        {customProvider ? (
          <OverridableStore>{content}</OverridableStore>
        ) : (
          content
        )}
      </Provider>
    </AllowedOriginsContext.Provider>
  );
};

export default DynamicForm;
