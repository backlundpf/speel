// SharePoint item-level permission shapes. `SPRoleAssignment`, `BasePermissions` and
// `ISecurable` are wire-accurate: PascalCase, exactly as the REST expand hands them over.
// `RoleAssignment` is the library's own dialect; `asRoleAssignments` bridges the two.

import type { Principal } from "@speel/core";
import type { RoleDefinition } from "../Roles/roleDefinitions.js";

/** One item-level role assignment as SharePoint reports it: a principal plus its bindings. */
export interface SPRoleAssignment {
  Member: Principal;
  RoleDefinitionBindings: RoleDefinition[];
}

/**
 * Who holds which roles on a resource. The member is a `Principal` because a role assignment
 * names either a user or a group and the caller must be able to tell which — `PrincipalType`
 * carries that (1 = user, 8 = SharePoint group).
 */
export interface RoleAssignment {
  member: Principal;
  /** Role definition names — 'Full Control', 'Contribute'. */
  roles: string[];
}

/** SharePoint 64-bit permission mask, split into two 32-bit halves. */
export interface BasePermissions {
  High: number;
  Low: number;
}

/**
 * What a securable row carries once `@speel/identity` is in the compilation: the module
 * augmentation adds exactly these members to `SpeelEntity`, so every entity satisfies
 * this structurally. `RoleAssignments` and `HasUniqueRoleAssignments` load together
 * through `.expand((x) => x.RoleAssignments)` on a context extending `IdentityDbContext`;
 * `EffectiveBasePermissions` is a typed placeholder with no loader yet.
 */
export interface ISecurable {
  readonly RoleAssignments?: SPRoleAssignment[];
  readonly HasUniqueRoleAssignments?: boolean;
  readonly EffectiveBasePermissions?: BasePermissions;
}
