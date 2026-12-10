import { openMonths } from "./months";

const NONE: ReadonlySet<string> = new Set();

/**
 * The months whose monthly report is final, so they take no more statuses: the one place the
 * app learns them. Nothing finalises a month yet, so none are; null would mean still loading,
 * and every caller already treats it so.
 */
export function useFinalisedMonths(): ReadonlySet<string> | null {
  return NONE;
}

/** The months open for statuses on `today`, newest first; null while that isn't known yet. */
export function useOpenMonths(today: Date): readonly string[] | null {
  const finalised = useFinalisedMonths();
  return finalised ? openMonths(today, finalised) : null;
}
