import type { Meta, StoryObj } from "@storybook/react";
import Example from "./Example";

const meta: Meta<typeof Example> = {
  title: "StepperField",
  component: Example,
  args: { variant: "numbers", orientation: "horizontal", allow: "visited" },
  argTypes: {
    variant: { control: "select", options: ["numbers", "dots", "bar", "tabs"] },
    orientation: { control: "select", options: ["horizontal", "vertical"] },
    allow: { control: "select", options: ["none", "visited", "any"] },
  },
};

export default meta;

type Story = StoryObj<typeof Example>;

export const Numbers: Story = {};
export const Dots: Story = { args: { variant: "dots" } };
export const Bar: Story = { args: { variant: "bar" } };
export const Tabs: Story = { args: { variant: "tabs" } };
export const Vertical: Story = { args: { orientation: "vertical" } };
