// Plain data, no speel imports: the reporting calendar, in local time throughout.
import { MONTH_KEY } from "../../entities/statusValues";

const pad = (n: number): string => String(n).padStart(2, "0");

/** A date's month as stored: `YYYY-MM`. */
export const monthKey = (d: Date): string =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

/** Whether `key` is a stored month (`YYYY-MM`). */
export const isMonthKey = (key: unknown): key is string =>
  typeof key === "string" && MONTH_KEY.test(key);

const parse = (key: string): { y: number; m: number } => ({
  y: Number(key.slice(0, 4)),
  m: Number(key.slice(5, 7)) - 1,
});

/** The month `n` months after `key` (before, for a negative `n`). */
export function addMonths(key: string, n: number): string {
  const { y, m } = parse(key);
  return monthKey(new Date(y, m + n, 1));
}

/**
 * The months still open for statuses, newest first: this month, and last month until its
 * report is finalised, so a status can be written in the first days of the next month.
 */
export function openMonths(
  today: Date,
  finalised: ReadonlySet<string>,
): string[] {
  const current = monthKey(today);
  return [current, addMonths(current, -1)].filter((k) => !finalised.has(k));
}

const label = (
  key: string,
  today: Date,
  month: "long" | "short",
  locale?: string,
): string => {
  const { y, m } = parse(key);
  return new Date(y, m, 1).toLocaleDateString(locale, {
    month,
    ...(y !== today.getFullYear() ? { year: "numeric" } : {}),
  });
};

/** "November", or "December 2025" when the year isn't today's. */
export const monthName = (key: string, today: Date, locale?: string): string =>
  label(key, today, "long", locale);

/** "Nov", or "Dec 2025" when the year isn't today's. */
export const monthShort = (key: string, today: Date, locale?: string): string =>
  label(key, today, "short", locale);
