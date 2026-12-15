/** A column or field's key, whether a field reference or a custom column. */
type Keyed = string | { key: string };

/** `items` less those whose key is in `omit` — for a host that shows fewer fields. */
export function withoutFields<T extends Keyed>(
  items: readonly T[],
  omit: readonly string[] | undefined,
): T[] {
  if (!omit || omit.length === 0) return [...items];
  return items.filter((i) => !omit.includes(typeof i === "string" ? i : i.key));
}
