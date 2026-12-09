// Plain data, no speel imports: unit-tested on its own.

/** A due date as a card shows it: "Dec 29", with the year only when it is not this year. */
export function shortDate(d: Date, today: Date, locale?: string): string {
  return d.toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
    ...(d.getFullYear() !== today.getFullYear()
      ? { year: "numeric" as const }
      : {}),
  });
}
