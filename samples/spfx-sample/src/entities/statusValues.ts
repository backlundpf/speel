// Plain data, no speel imports: app logic and its unit tests read these without loading the
// entity model.

/** A monthly status's RAG, matching the report's G / Y / R. */
export const RAG_VALUES = ["Green", "Yellow", "Red"] as const;
export type Rag = (typeof RAG_VALUES)[number];

/** A monthly status's states. Locked is set only when the month's report is finalised. */
export const STATUS_STATES = ["Draft", "Submitted", "Locked"] as const;
export type StatusState = (typeof STATUS_STATES)[number];

/** A stored month: `YYYY-MM`. */
export const MONTH_KEY = /^\d{4}-(0[1-9]|1[0-2])$/;

export const isRag = (v: unknown): v is Rag =>
  (RAG_VALUES as readonly unknown[]).includes(v);

/** Submitted for every purpose that reads a status as reported: Submitted, or Locked (a
 *  submitted status whose month is final). */
export const isSubmittedState = (s: string | null | undefined): boolean =>
  s === "Submitted" || s === "Locked";
