import type { RoleKind } from "@speel/identity";

/** SharePoint's `RoleTypeKind` numbers. */
const KINDS: Record<number, RoleKind> = {
  1: "guest",
  2: "reader",
  3: "contributor",
  4: "webDesigner",
  5: "administrator",
  6: "editor",
  7: "reviewer",
  8: "restrictedReader",
  9: "restrictedGuest",
  255: "system",
};

/**
 * 0 marks a custom role. A number not listed is still one of SharePoint's own, so it gets a
 * kind too — that is what keeps identity from editing or deleting it.
 */
export function roleKind(typeKind: unknown): RoleKind | undefined {
  if (typeof typeKind !== "number" || typeKind === 0) return undefined;
  return KINDS[typeKind] ?? "other";
}

/** A wire role definition as identity reads it: `Kind` in place of `RoleTypeKind`. */
export function toRoleRecord(
  rec: Record<string, unknown>,
): Record<string, unknown> {
  const { RoleTypeKind, ...role } = rec;
  const kind = roleKind(RoleTypeKind);
  if (kind !== undefined) role.Kind = kind;
  return role;
}
