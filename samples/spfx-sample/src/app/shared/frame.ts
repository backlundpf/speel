import * as React from "react";

/** The app's one breakpoint: at this width and under, two-column regions stack. */
export const NARROW_PX = 720;

/**
 * Makes a host element fill its column: never sized to its content (a flex row's item, a
 * grid item that starts at its own width), never pushed wider than the column. The web part
 * calls it on its own element, the one element above the app that the app owns.
 */
export function fillColumn(el: HTMLElement): void {
  el.style.width = "100%";
  el.style.minWidth = "0";
  el.style.boxSizing = "border-box";
}

/**
 * Marks `ref`'s element `data-narrow` while it is NARROW_PX wide or less. A ResizeObserver,
 * not a CSS container query: inline-size containment would give the element no width of its
 * own, and a content-sized ancestor would then collapse the app to nothing.
 */
export function useNarrowFlag(ref: React.RefObject<HTMLElement>): void {
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const set = (width: number): void => {
      if (width <= NARROW_PX) el.setAttribute("data-narrow", "");
      else el.removeAttribute("data-narrow");
    };
    set(el.getBoundingClientRect().width);
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) set(e.contentRect.width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
}
