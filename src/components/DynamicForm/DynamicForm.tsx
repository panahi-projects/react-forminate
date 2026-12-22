//External libraries & tools import
import { useContext } from "react";

//Global internal imports
import {
  FormContext,
  FormProvider as DefaultFormProvider,
  FormThemeProvider,
} from "@/context";
import { FormStoreContext } from "@/context/formStore";
import { useOverridableFormStore } from "@/hooks/formStoreHooks";
import { DynamicFormType } from "@/types";

//Relative internal import
import FormContent from "./FormContent";

// A provider can wrap FormProvider and override its public contexts, e.g. to
// intercept setValue or to add server errors. The form below follows them.
const OverridableStore = ({ children }: { children: React.ReactNode }) => (
  <FormStoreContext.Provider value={useOverridableFormStore()}>
    {children}
  </FormStoreContext.Provider>
);

const DynamicForm: React.FC<DynamicFormType> = ({
  formId,
  formData,
  onSubmit,
  isLoading = false,
  customProvider,
}) => {
  const existingContext = useContext(FormContext);
  const Provider = customProvider || DefaultFormProvider; // Use the custom provider if available

  const { theme, layout } = formData.options ?? {};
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

  if (existingContext) return <OverridableStore>{content}</OverridableStore>;
  return (
    <Provider formSchema={formData} formId={formId}>
      {customProvider ? (
        <OverridableStore>{content}</OverridableStore>
      ) : (
        content
      )}
    </Provider>
  );
};

export default DynamicForm;
