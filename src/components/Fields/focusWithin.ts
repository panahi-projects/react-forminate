import { FocusEvent, FocusEventHandler } from "react";

type Handlers = {
  onFocus?: FocusEventHandler<any>;
  onBlur?: FocusEventHandler<any>;
};

const movedWithin = (event: FocusEvent) =>
  event.currentTarget.contains(event.relatedTarget as Node | null);

/** Focus handlers for a field of several elements, which count as one. */
export const focusWithin = ({ onFocus, onBlur }: Handlers): Handlers => ({
  onFocus: (event) => {
    if (!movedWithin(event)) onFocus?.(event);
  },
  onBlur: (event) => {
    if (!movedWithin(event)) onBlur?.(event);
  },
});
