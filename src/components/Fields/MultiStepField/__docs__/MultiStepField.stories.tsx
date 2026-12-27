import type { Meta, StoryObj } from "@storybook/react";
import Example from "./Example";

const meta: Meta<typeof Example> = {
  title: "MultiStepField",
  component: Example,
};

export default meta;

export const SampleField: StoryObj<typeof Example> = {};
