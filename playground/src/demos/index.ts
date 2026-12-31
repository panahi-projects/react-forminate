import { conditionalDemo } from "./conditional";
import { conditionsDemo } from "./conditions";
import { controlDemo } from "./control";
import { dynamicDemo } from "./dynamic";
import { eventsDemo } from "./events";
import { extensibilityDemo } from "./extensibility";
import { filesDemo } from "./files";
import { imagesDemo } from "./images";
import { inputsDemo } from "./inputs";
import { layoutDemo } from "./layout";
import { multiFormDemo } from "./multi-form";
import { multiStepDemo } from "./multi-step";
import { optionStatesDemo } from "./option-states";
import { overviewDemo } from "./overview";
import { selectionDemo } from "./selection";
import { storedDemo } from "./stored";
import { stylingDemos } from "./styling";
import { stepperDemo } from "./stepper";
import type { Demo } from "./types";
import { validationDemo } from "./validation";

export const demos: Demo[] = [
  overviewDemo,
  inputsDemo,
  selectionDemo,
  filesDemo,
  layoutDemo,
  imagesDemo,
  validationDemo,
  conditionalDemo,
  conditionsDemo,
  multiStepDemo,
  stepperDemo,
  dynamicDemo,
  optionStatesDemo,
  eventsDemo,
  controlDemo,
  extensibilityDemo,
  storedDemo,
  multiFormDemo,
  ...stylingDemos,
];
