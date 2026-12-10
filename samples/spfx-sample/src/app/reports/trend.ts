import type { Trend } from "./reportTypes";

/** A trend as the pack reads it: the arrow never stands without its word. */
export const TREND_TEXT: Record<Trend, string> = {
  Up: "↑ Up",
  Down: "↓ Down",
  Same: "→ Same",
  New: "New",
  "—": "—",
};
