import * as React from "react";
import { PRINT_CSS } from "./printStyles";

export interface PrintWindow {
  /** The window's root element, to portal into; null while no window is open. */
  target: HTMLElement | null;
  /** Opens the window, or brings an open one forward. False when the browser blocked it. */
  open: () => boolean;
  close: () => void;
}

/**
 * A print window of the app's own: an empty popup given a standards-mode document, one
 * stylesheet and a root to render into. It closes when the screen that owns it goes (or the
 * page does), and `target` turns null when the user closes it.
 */
export function usePrintWindow(title: string): PrintWindow {
  const win = React.useRef<Window | null>(null);
  const [target, setTarget] = React.useState<HTMLElement | null>(null);

  const close = React.useCallback((): void => {
    const w = win.current;
    win.current = null;
    setTarget(null);
    if (w && !w.closed) w.close();
  }, []);

  const open = React.useCallback((): boolean => {
    const current = win.current;
    if (current && !current.closed) {
      current.focus();
      return true;
    }
    // No noopener: the app writes into the window.
    const w = window.open("", "_blank", "popup,width=900,height=1100");
    if (!w) return false;
    const doc = w.document;
    doc.open();
    doc.write(
      '<!DOCTYPE html><html><head><meta charset="utf-8"><title></title><style></style></head><body><div id="report-print"></div></body></html>',
    );
    doc.close();
    doc.documentElement.lang = document.documentElement.lang || "en";
    doc.title = title;
    doc.querySelector("style")!.textContent = PRINT_CSS;
    // Closed, reloaded or sent elsewhere: the pack is gone from it. A window left open
    // (reloaded, say) is closed too, so Print never leaves a blank one behind.
    w.addEventListener("pagehide", () => {
      if (win.current !== w) return;
      win.current = null;
      setTarget(null);
      setTimeout(() => {
        if (!w.closed) w.close();
      });
    });
    win.current = w;
    setTarget(doc.getElementById("report-print"));
    w.focus();
    return true;
  }, [title]);

  React.useEffect(() => {
    const w = win.current;
    if (w && !w.closed) w.document.title = title;
  }, [title]);

  React.useEffect(() => {
    window.addEventListener("pagehide", close);
    return () => {
      window.removeEventListener("pagehide", close);
      close();
    };
  }, [close]);

  return { target, open, close };
}
