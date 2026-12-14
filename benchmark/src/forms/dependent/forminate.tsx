import { useEffect, useRef } from "react";
import {
  DynamicForm,
  FormProvider,
  useFormActions,
  useFormValue,
  type FormDataCollectionType,
} from "react-forminate";
import type { BenchFormProps } from "../../bench-types";
import { CITIES_BY_COUNTRY, COUNTRIES } from "./data";

const formData: FormDataCollectionType = {
  formId: "dependent",
  fields: [
    {
      fieldId: "country",
      type: "select",
      label: "Country",
      placeholder: "Select a country",
      options: COUNTRIES,
      required: true,
      requiredMessage: "Please choose a country",
    },
    {
      fieldId: "city",
      type: "select",
      label: "City",
      placeholder: "Select a city",
      options: {
        // @ts-expect-error computed options work at runtime but aren't typed
        fn: ({ values }) => CITIES_BY_COUNTRY[String(values.country)] ?? [],
        dependsOn: ["country"],
      },
      required: true,
      requiredMessage: "Please choose a city",
    },
    {
      fieldId: "postalCode",
      type: "text",
      label: "Postal code",
      required: true,
      requiredMessage: "Postal code is required",
      validation: [
        {
          pattern: "^[A-Za-z0-9 -]{3,10}$",
          message: "Enter a valid postal code",
        },
      ],
    },
  ],
};

// The schema has no "reset this field when that one changes" for static
// options, so a component inside the form's provider clears the city.
function ResetCityOnCountryChange() {
  const country = useFormValue("country");
  const { setValue } = useFormActions();
  const previousCountry = useRef(country);

  useEffect(() => {
    if (previousCountry.current === country) return;
    previousCountry.current = country;
    setValue("city", "");
  }, [country, setValue]);

  return null;
}

export default function DependentForm({ onSubmit }: BenchFormProps) {
  return (
    <FormProvider formSchema={formData}>
      <ResetCityOnCountryChange />
      <DynamicForm
        formData={formData}
        onSubmit={(values, isValid) => {
          if (isValid) onSubmit(values);
        }}
      />
    </FormProvider>
  );
}
