import { FormDataContext } from "@/components/DynamicForm/SubmitButton";
import { isRegisteredField } from "@/components/DynamicFormField/fieldRegistry";
import wrapperStyles from "@/components/FieldWrapper/FieldWrapper.module.css";
import OptionsStatus from "@/components/OptionsStatus/OptionsStatus";
import { useFormWatch } from "@/hooks/formStoreHooks";
import { useClassNames } from "@/hooks/useClassNames";
import { FormFieldType } from "@/types";
import { isChoiceField } from "@/utils";
import React, {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from "react";
import { runsOf } from "./runActions";

/** What the actions of a field's events have to say, below the field. */
const EventStatus: React.FC<{ field: FormFieldType }> = ({ field }) => {
  const { fieldId, type, classNames } = field;
  const watcher = useFormWatch();
  const { context } = watcher;
  const value = watcher.get("values", fieldId);
  const formData = useContext(FormDataContext);
  const cn = useClassNames({ type, classNames });
  const status = useRef<HTMLDivElement>(null);
  const forms = runsOf(context);

  const getNote = () => forms?.notes.get(fieldId);
  const note = useSyncExternalStore(
    forms?.subscribe ?? (() => () => {}),
    getNote,
    getNote
  );

  useLayoutEffect(() => {
    const form = status.current?.closest("form");
    forms?.places.set(fieldId, { context, formData, form });
  });
  useEffect(
    () => () => {
      // Not for a field that is only hidden: what it asked for still counts.
      if (forms?.places.get(fieldId)?.form?.isConnected === false) {
        forms.stop(fieldId);
        forms.places.delete(fieldId);
      }
    },
    [forms, fieldId]
  );

  const hasOptions =
    !isRegisteredField(type) && isChoiceField(field) && !!field.dynamicOptions;
  const shown = note && Object.is(note.value, value) ? note : undefined;
  return (
    <>
      {hasOptions && <OptionsStatus field={field} />}
      <div
        // The other one has the id that the field refers to.
        id={`${fieldId}-${hasOptions || type === "gridview" ? "message" : "status"}`}
        role="status"
        ref={status}
        data-tone={shown?.tone}
        className={
          shown &&
          cn(
            "eventMessage",
            wrapperStyles[
              shown.tone === "error" ? "errorMessage" : "description"
            ]
          )
        }
      >
        {shown?.text}
      </div>
    </>
  );
};

export default EventStatus;
