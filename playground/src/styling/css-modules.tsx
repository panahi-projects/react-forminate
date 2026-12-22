import { DynamicForm } from "react-forminate";
import styles from "./css-modules.module.css";
import { schema } from "./schema";

// The class names in the module are the names of the parts.
const { multi, ...classNames } = styles;

const CssModules = () => (
  <DynamicForm
    formData={{
      ...schema,
      options: {
        theme: {
          unstyled: true,
          classNames,
          fields: { multiSelect: { input: multi } },
        },
      },
    }}
  />
);

export default CssModules;
