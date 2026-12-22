import type { ReactNode } from "react";

export interface Demo {
  id: string;
  title: string;
  summary: string;
  /** Field types and features this demo exercises. */
  covers: string[];
  /** Library bugs this page runs into; shown as a callout above the demo. */
  knownIssues?: string[];
  render: () => ReactNode;
}
