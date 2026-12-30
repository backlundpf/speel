import type { Principal } from "@speel/core";

/**
 * Who holds which roles on a resource. The member is a `Principal` because a role assignment
 * names either a user or a group and the caller must be able to tell which — `PrincipalType`
 * carries that (1 = user, 8 = SharePoint group).
 */
export interface RoleAssignment {
  member: Principal;
  /**
   * Role definition names — 'Full Control', 'Contribute'. Every role the platform reports,
   * including ones it assigned itself.
   */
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
 * this structurally. The two load together through `.expand((x) => x.RoleAssignments)`
 * on a context extending `IdentityDbContext`; `undefined` means not loaded.
 */
export interface ISecurable {
  readonly RoleAssignments?: RoleAssignment[];
  readonly HasUniqueRoleAssignments?: boolean;
}
