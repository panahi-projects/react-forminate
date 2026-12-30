import type { Demo } from "./types";

// Every field type registered in src/components/DynamicFormField and where it is shown.
const FIELD_TYPES: [type: string, demo: string][] = [
  ["text", "inputs"],
  ["email", "inputs"],
  ["password", "inputs"],
  ["number", "inputs"],
  ["tel", "inputs"],
  ["url", "inputs"],
  ["search", "inputs"],
  ["date", "inputs"],
  ["textarea", "inputs"],
  ["select", "selection"],
  ["multiSelect", "selection"],
  ["radio", "selection"],
  ["checkbox", "selection"],
  ["file", "files"],
  ["group", "layout"],
  ["container", "layout"],
  ["multiStep", "multi-step"],
  ["stepper", "stepper"],
  ["spacer", "layout"],
  ["content", "layout"],
  ["gridview", "dynamic"],
  ["button", "control"],
];

const Overview = () => (
  <div className="card">
    <p>
      Each page renders a real <code>DynamicForm</code> next to its live values,
      errors and last submit result. Open “Demo source” under any page to see
      the schema that produced it.
    </p>
    <table className="coverage">
      <thead>
        <tr>
          <th>Field type</th>
          <th>Demo</th>
        </tr>
      </thead>
      <tbody>
        {FIELD_TYPES.map(([type, demo]) => (
          <tr key={type}>
            <td>
              <code>{type}</code>
            </td>
            <td>
              <a href={`#/${demo}`}>{demo}</a>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

export const overviewDemo: Demo = {
  id: "overview",
  title: "Overview",
  summary: "Coverage of every built-in field type, and where to find it.",
  covers: [],
  render: () => <Overview />,
};
