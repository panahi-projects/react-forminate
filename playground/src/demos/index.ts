import { conditionalDemo } from "./conditional";
import { conditionsDemo } from "./conditions";
import { controlDemo } from "./control";
import { dynamicDemo } from "./dynamic";
import { extensibilityDemo } from "./extensibility";
import { filesDemo } from "./files";
import { inputsDemo } from "./inputs";
import { layoutDemo } from "./layout";
import { multiFormDemo } from "./multi-form";
import { multiStepDemo } from "./multi-step";
import { optionStatesDemo } from "./option-states";
import { overviewDemo } from "./overview";
import { selectionDemo } from "./selection";
import { stylingDemos } from "./styling";
import type { Demo } from "./types";
import { validationDemo } from "./validation";

export const demos: Demo[] = [
  overviewDemo,
  inputsDemo,
  selectionDemo,
  filesDemo,
  layoutDemo,
  validationDemo,
  conditionalDemo,
  conditionsDemo,
  multiStepDemo,
  dynamicDemo,
  optionStatesDemo,
  controlDemo,
  extensibilityDemo,
  multiFormDemo,
  ...stylingDemos,
];
