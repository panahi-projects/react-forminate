/** The text of a function that `parseSchema` can compute, as JSON holds it. */
export type StoredFunction = {
  $fn: string;
  /** Data that the function gets as its second argument. */
  args?: unknown;
};

/** The name of a function, component or element in the `host` of the app. */
export type HostReference = {
  $host: string;
  /** Data that a function gets as its second argument. */
  args?: unknown;
};

/** What a stored schema may refer to by name, as in `{ "$host": "name" }`. */
export type SchemaHost = Record<string, unknown>;

export interface StringifySchemaOptions {
  host?: SchemaHost;
}

export interface ParseSchemaOptions extends StringifySchemaOptions {
  /**
   * Gets what can't be used, with its path, e.g.
   * `fields[0].validation[0].custom.$fn`. By default it goes to the console.
   */
  onProblem?: (path: string, problem: string) => void;
}
