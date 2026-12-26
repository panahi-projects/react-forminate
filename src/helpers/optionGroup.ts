export type OptionGroup = {
  /** Whether a blur of one of the options leaves the user in the group. */
  keeps: (movedTo?: EventTarget | null) => boolean;
  stop: () => void;
};

/**
 * Follows the user through the options of a radio or checkbox group, which
 * count as one field, and calls onLeave when a press or the focus lands
 * elsewhere. Blur events alone can't tell: a click on the label of another
 * option, and in Safari on the option itself, blurs without saying where the
 * focus goes, or gives no focus that could be lost later.
 */
export const followOptionGroup = (
  group: Element,
  onLeave: () => void
): OptionGroup => {
  // A shadow root has a focus of its own.
  const root = group.getRootNode() as Document | ShadowRoot;
  let pressed = false;

  const follow = (event: Event) => {
    if (!group.isConnected) return stop(); // the field was removed
    if (event.composedPath().includes(group)) {
      // The blur that a press causes comes right after it.
      pressed = event.type === "mousedown";
      setTimeout(() => (pressed = false));
    } else if (!group.contains(root.activeElement)) onLeave();
    // Otherwise a blur follows if the group loses the focus.
  };
  const stop = () => {
    document.removeEventListener("mousedown", follow, true);
    document.removeEventListener("focusin", follow, true);
  };
  document.addEventListener("mousedown", follow, true);
  document.addEventListener("focusin", follow, true);

  return {
    keeps: (movedTo) => (movedTo ? group.contains(movedTo as Node) : pressed),
    stop,
  };
};
