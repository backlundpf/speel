import * as React from "react";

export interface InlineEdit {
  mode: "view" | "edit";
  /** Switches to edit; focus goes into the form's first field. */
  edit: () => void;
  /** Back to view after a save or cancel; focus returns to the Edit button. */
  backToView: () => void;
  /** Wraps the form, so the first field can be found. */
  formArea: React.RefObject<HTMLDivElement>;
  /** Wraps the Edit button, so focus can come back to it. */
  editButton: React.RefObject<HTMLSpanElement>;
}

/**
 * A panel's form, read first and switched to edit by the app. The app switches, so it places
 * focus too: into the form's first field on Edit, back onto Edit after Save or Cancel (the
 * button it was on is gone by then). A new `resetKey` (another record) starts in view.
 */
export function useInlineEdit(resetKey: unknown): InlineEdit {
  const [mode, setMode] = React.useState<"view" | "edit">("view");
  React.useEffect(() => setMode("view"), [resetKey]);
  const formArea = React.useRef<HTMLDivElement>(null);
  const editButton = React.useRef<HTMLSpanElement>(null);
  const focusOnView = React.useRef(false);
  React.useEffect(() => {
    if (mode === "view") {
      if (!focusOnView.current) return undefined;
      focusOnView.current = false;
      editButton.current?.querySelector("button")?.focus();
      return undefined;
    }
    // The form renders its fields a frame or two after it mounts.
    let frame = 0;
    let tries = 0;
    const focusFirst = (): void => {
      const field = formArea.current?.querySelector<HTMLElement>(
        "input:not([type=hidden]):not([disabled]), textarea:not([disabled]), [role=combobox]",
      );
      if (field) field.focus();
      else if (++tries < 30) frame = requestAnimationFrame(focusFirst);
    };
    focusFirst();
    return () => cancelAnimationFrame(frame);
  }, [mode]);
  const edit = React.useCallback(() => setMode("edit"), []);
  const backToView = React.useCallback(() => {
    focusOnView.current = true;
    setMode("view");
  }, []);
  return { mode, edit, backToView, formArea, editButton };
}
