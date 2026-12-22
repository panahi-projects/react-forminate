import {
  Button,
  Checkbox,
  MenuItem,
  OutlinedInput,
  Radio,
  Select,
} from "@mui/material";
import styled from "@emotion/styled";
import {
  DynamicForm,
  registerField,
  useField,
  type FormTheme,
  type SelectFieldType,
} from "react-forminate";
import "react-forminate/styles.css";
import { schema } from "./schema";

const Page = styled.div`
  max-width: 560px;
  margin: 0 auto;
  font-family: Roboto, Helvetica, Arial, sans-serif;
  --rf-primary: #1976d2;
  --rf-font: Roboto, Helvetica, Arial, sans-serif;
`;

// The library's props, passed on under the names MUI uses.
const TextInput = ({
  "aria-invalid": invalid,
  "aria-describedby": describedBy,
  "aria-label": label,
  ...props
}: Record<string, any>) => (
  <OutlinedInput
    {...props}
    fullWidth
    size="small"
    error={invalid}
    inputProps={{ "aria-describedby": describedBy, "aria-label": label }}
  />
);

const theme: FormTheme = {
  components: {
    input: TextInput,
    textarea: (props) => <TextInput {...props} multiline minRows={3} />,
    checkbox: (props) => <Checkbox {...props} size="small" />,
    radio: (props) => <Radio {...props} size="small" />,
    button: (props) => <Button {...props} variant="contained" />,
  },
};

const SelectField = (props: SelectFieldType) => {
  const { fieldId, fieldValue, eventHandlers } =
    useField<SelectFieldType>(props);
  const { onBlur, onFocus, onChange } = eventHandlers.htmlHandlers;
  return (
    <Select
      id={fieldId}
      value={fieldValue as string}
      displayEmpty
      size="small"
      error={!!props["aria-invalid"]}
      onBlur={onBlur as never}
      onFocus={onFocus as never}
      onChange={(event) => onChange?.(event as never)}
    >
      <MenuItem value="" disabled>
        {props.placeholder}
      </MenuItem>
      {props.options?.map((option) => {
        const { value, label } =
          typeof option === "string"
            ? { value: option, label: option }
            : option;
        return (
          <MenuItem key={value} value={value}>
            {label}
          </MenuItem>
        );
      })}
    </Select>
  );
};
registerField("select", SelectField);

const Mui = () => (
  <Page>
    <DynamicForm formData={{ ...schema, options: { theme } }} />
  </Page>
);

export default Mui;
