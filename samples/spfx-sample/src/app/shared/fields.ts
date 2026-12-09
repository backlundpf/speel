// Plain data, no speel imports.

/** Whether a field's value counts as nothing recorded: null, blank text or an empty list.
 *  `false` and `0` are values. */
const isEmpty = (v: unknown): boolean =>
  v === null ||
  v === undefined ||
  (typeof v === "string" && v.trim() === "") ||
  (Array.isArray(v) && v.length === 0);

/** The fields of `entity` that hold something, in the order given: a view-mode form shows
 *  these and leaves the empty ones out. A navigation that is not loaded counts by its
 *  foreign key (`Owner` by `OwnerId`). */
export function filledFields(
  entity: object,
  fields: readonly string[],
): string[] {
  const values = entity as Record<string, unknown>;
  return fields.filter(
    (f) => !isEmpty(values[f]) || !isEmpty(values[`${f}Id`]),
  );
}
