import type { PermissionKind } from "../Permissions/PermissionKind.js";

/**
 * A provider's stable, language-independent names for the roles its platform defines. Empty
 * here: each provider package adds its own by augmentation.
 */
export interface RoleKindNames {}
export type RoleKind = keyof RoleKindNames;

/** A role definition ("Full Control", "Edit", "Read", …), as the provider reports it. */
export interface RoleDefinition {
  Id: number;
  Name?: string;
  Description?: string;
  /** Which of the platform's own roles this is. Absent on custom roles. */
  Kind?: RoleKind;
}

/** A permission level to create: its name, its display extras, and what it permits. */
export interface RoleDefinitionSpec {
  name: string;
  description?: string;
  order?: number;
  permissions: readonly PermissionKind[];
}

/** A level to create from another's permissions, with the difference expressed in names. */
export interface RoleDefinitionCloneSpec {
  name: string;
  description?: string;
  order?: number;
  add?: readonly PermissionKind[];
  remove?: readonly PermissionKind[];
}

/**
 * What to change on a level: either the whole permission set or a delta, never both — the
 * two have no combined meaning. The union is what makes the second form a compile error;
 * `roles.update` re-checks at runtime, because a cast can always reach past a type, so a
 * provider may treat the two as exclusive.
 */
export type RoleDefinitionChanges = {
  name?: string;
  description?: string;
  order?: number;
} & (
  | { permissions?: readonly PermissionKind[]; add?: never; remove?: never }
  | {
      permissions?: never;
      add?: readonly PermissionKind[];
      remove?: readonly PermissionKind[];
    }
);

// Sets only the fields that are present — `exactOptionalPropertyTypes` forbids assigning
// `undefined` to an optional property.
export function toRoleDefinition(rec: Record<string, unknown>): RoleDefinition {
  const rd: RoleDefinition = { Id: rec.Id as number };
  if (rec.Name !== undefined) rd.Name = rec.Name as string;
  if (rec.Description !== undefined) rd.Description = rec.Description as string;
  if (rec.Kind !== undefined) rd.Kind = rec.Kind as RoleKind;
  return rd;
}
