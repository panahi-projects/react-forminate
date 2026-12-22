// Shortened copies of shadcn/ui's Input, Textarea, Button, Checkbox and Select.
import { Checkbox as RadixCheckbox, Select as RadixSelect } from "radix-ui";
import type { ComponentProps } from "react";
import { twMerge } from "tailwind-merge";

const field =
  "w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20";

export const Input = ({ className, ...props }: ComponentProps<"input">) => (
  <input className={twMerge(field, "h-9", className)} {...props} />
);

export const Textarea = ({
  className,
  ...props
}: ComponentProps<"textarea">) => (
  <textarea className={twMerge(field, "min-h-16 py-2", className)} {...props} />
);

export const Button = ({ className, ...props }: ComponentProps<"button">) => (
  <button
    className={twMerge(
      "h-9 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-xs hover:bg-primary/90 disabled:opacity-50",
      className
    )}
    {...props}
  />
);

export const Checkbox = (props: ComponentProps<typeof RadixCheckbox.Root>) => (
  <RadixCheckbox.Root
    {...props}
    className="size-4 rounded-[4px] border border-input shadow-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground"
  >
    <RadixCheckbox.Indicator className="block text-xs leading-none">
      ✓
    </RadixCheckbox.Indicator>
  </RadixCheckbox.Root>
);

export const Select = ({
  placeholder,
  items,
  trigger,
  ...props
}: ComponentProps<typeof RadixSelect.Root> & {
  placeholder?: string;
  items: { value: string; label: string }[];
  trigger: ComponentProps<typeof RadixSelect.Trigger>;
}) => (
  <RadixSelect.Root {...props}>
    <RadixSelect.Trigger
      {...trigger}
      className={twMerge(
        field,
        "flex h-9 items-center justify-between data-placeholder:text-muted-foreground"
      )}
    >
      <RadixSelect.Value placeholder={placeholder} />
      <RadixSelect.Icon className="text-[10px]">▼</RadixSelect.Icon>
    </RadixSelect.Trigger>
    <RadixSelect.Portal>
      <RadixSelect.Content
        position="popper"
        className="z-10 min-w-(--radix-select-trigger-width) rounded-md border border-input bg-background p-1 shadow-md"
      >
        <RadixSelect.Viewport>
          {items.map(({ value, label }) => (
            <RadixSelect.Item
              key={value}
              value={value}
              className="cursor-default rounded-sm px-2 py-1.5 text-sm outline-none data-highlighted:bg-accent"
            >
              <RadixSelect.ItemText>{label}</RadixSelect.ItemText>
            </RadixSelect.Item>
          ))}
        </RadixSelect.Viewport>
      </RadixSelect.Content>
    </RadixSelect.Portal>
  </RadixSelect.Root>
);
