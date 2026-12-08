import * as React from "react";
import { ShowcaseHost } from "./ShowcaseHost";

/**
 * Wraps the tracker in the showcase layer: off unless the URL says `?showcase=1` (or
 * Ctrl+Shift+F2 turns it on), and then a badge on every feature the app marks, a panel naming
 * the speel capabilities behind it, and the skin picker. Removing the showcase is deleting
 * this folder and the one call to this function.
 */
export function withShowcase(app: React.ReactElement): React.ReactElement {
  return <ShowcaseHost>{app}</ShowcaseHost>;
}
