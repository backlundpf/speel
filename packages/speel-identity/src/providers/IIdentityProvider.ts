import type { ISecurable } from "../Permissions/permissionTypes.js";
import type { PermissionKind } from "../Permissions/PermissionKind.js";
import type { ResolvedResource } from "../Permissions/resources.js";
import type {
  RoleDefinitionChanges,
  RoleDefinitionCloneSpec,
  RoleDefinitionSpec,
  RoleKind,
} from "../Roles/roleDefinitions.js";

/**
 * What SharePoint exposes and speel's storage provider does not.
 *
 * Listing site users and groups is a read of the `IdentityDbContext`'s sets — the storage
 * provider serves those as provider sources — so this seam holds what is left: the current
 * user, provisioning a user, membership, role definitions, directory search, permissions.
 *
 * Every method returns raw records, which identity maps into its principal types.
 * Implementations normalise search results into the same shape as the rest
 * (`Id`/`Title`/`LoginName`/`Email`/`PrincipalType`), because the people-picker endpoint
 * returns something quite unlike a site-user read.
 */
/**
 * A wire-ready mutation: every reference is already an id, login, or resolved resource,
 * and the token is how a result names the operation it answers.
 */
export type IdentityBatchOperation =
  | {
      readonly kind: "addGroupMember";
      readonly groupId: number;
      readonly loginName: string;
      readonly clientToken: string;
    }
  | {
      readonly kind: "removeGroupMember";
      readonly groupId: number;
      readonly userId: number;
      readonly clientToken: string;
    }
  | {
      readonly kind: "breakInheritance";
      readonly resource: ResolvedResource;
      readonly copyExisting: boolean;
      readonly resetDescendants: boolean;
      readonly clientToken: string;
    }
  | {
      readonly kind: "resetInheritance";
      readonly resource: ResolvedResource;
      readonly clientToken: string;
    }
  | {
      readonly kind: "grant";
      readonly resource: ResolvedResource;
      readonly principalId: number;
      readonly roleDefinitionId: number;
      readonly clientToken: string;
    }
  | {
      readonly kind: "revoke";
      readonly resource: ResolvedResource;
      readonly principalId: number;
      readonly roleDefinitionId: number;
      readonly clientToken: string;
    };

/** No serverData variant: every identity mutation returns void, so success carries only the token. */
export type IdentityBatchResult =
  | { readonly kind: "success"; readonly clientToken: string }
  | {
      readonly kind: "failure";
      readonly clientToken: string;
      readonly status?: number;
      readonly body?: string;
    }
  /** The request carrying it failed, so it may or may not have applied. `body` says why. */
  | {
      readonly kind: "unknown";
      readonly clientToken: string;
      readonly body?: string;
    }
  /** Never sent, because the save was aborted or an earlier request was lost. */
  | { readonly kind: "notSent"; readonly clientToken: string };

/**
 * The groups a site comes with. Which ones there are is the platform's business, so the
 * interface is empty here and a provider package names them by augmenting `@speel/identity`.
 */
export interface AssociatedGroupNames {}

/** Raw records for the associated groups; a key is absent or null when the site has none. */
export type AssociatedGroupRecords = {
  [K in keyof AssociatedGroupNames]?: Record<string, unknown> | null;
};

export interface IIdentityProvider {
  /**
   * The role the platform leaves the current user holding when inheritance is broken without
   * a copy. `applySecurables` revokes it unless the plan grants it. Leave unset when a break
   * adds nothing.
   */
  readonly callerRoleOnBreak?: RoleKind;

  getCurrentUserAsync(): Promise<Record<string, unknown>>;

  /**
   * Resolve a login to the site's user record, provisioning it when the person has
   * never visited. Returns the record in model spelling (`Id`, `Title`, `LoginName`,
   * `Email`, `PrincipalType`). Immediate, not staged: the caller needs the id.
   */
  ensureUserAsync(loginName: string): Promise<Record<string, unknown>>;
  /**
   * The groups a user belongs to. Group membership in the other direction — a group's
   * members — is not here: it reads through the storage provider's `siteGroupMembers`
   * source. The records are the endpoint's own, and like every group record this interface
   * returns they carry their own `PrincipalType`; `GroupManager` reads the same groups from
   * the `siteGroups` source for `OwnerId` and `CanCurrentUserViewMembership`.
   */
  getUserGroupsAsync(userId: number): Promise<Record<string, unknown>[]>;

  /**
   * Create a site group and return its record. Immediate rather than staged: the caller needs
   * the new id to reference it, and a staged operation has nothing to hand back.
   */
  createGroupAsync(
    title: string,
    description?: string,
  ): Promise<Record<string, unknown>>;

  /**
   * Make `ownerPrincipalId` — a user or a group — the owner of site group `groupId`.
   * Immediate, like `createGroupAsync`, which it follows when a group is created with an owner.
   */
  setGroupOwnerAsync(groupId: number, ownerPrincipalId: number): Promise<void>;

  /**
   * The groups the site comes with, keyed by `AssociatedGroupNames`; a group the site lacks is
   * null. One call, because the caller that wants any of them almost always wants the set.
   */
  getAssociatedGroupsAsync(): Promise<AssociatedGroupRecords>;

  /**
   * The web's role definitions ("Read", "Contribute", …). Effectively static per web;
   * `RoleDefinitionSet` caches the full catalogue on first read.
   */
  getRoleDefinitionsAsync(): Promise<Record<string, unknown>[]>;

  /**
   * Provision a permission level. Immediate rather than staged, like `createGroupAsync`:
   * the caller needs the new id, and a staged operation has nothing to hand back.
   *
   * Permissions cross this seam as names. Composing SharePoint's 64-bit mask is the
   * implementation's business, which is what keeps identity free of bit arithmetic.
   */
  createRoleDefinitionAsync(
    spec: RoleDefinitionSpec,
  ): Promise<Record<string, unknown>>;

  /** Create a level carrying `sourceId`'s permissions, adjusted by `add`/`remove`. */
  cloneRoleDefinitionAsync(
    sourceId: number,
    spec: RoleDefinitionCloneSpec,
  ): Promise<Record<string, unknown>>;

  /** Change a level; returns it as it stands afterwards. */
  updateRoleDefinitionAsync(
    id: number,
    changes: RoleDefinitionChanges,
  ): Promise<Record<string, unknown>>;

  /** Remove a level. SharePoint drops the assignments that named it. */
  deleteRoleDefinitionAsync(id: number): Promise<void>;

  searchPrincipalsAsync(
    query: string,
    maxResults: number,
  ): Promise<Record<string, unknown>[]>;

  /**
   * Everything permitted, in one call rather than an answer per kind: a page that asks four
   * questions about one list should cost one round trip, and a permissions panel wants the
   * whole set anyway. Omitting `loginName` means the current user.
   */
  getEffectivePermissionsAsync(
    resource: ResolvedResource,
    loginName?: string,
  ): Promise<ReadonlySet<PermissionKind>>;

  /**
   * The securable's whole permission state in one read: whether it is unique, and who holds
   * which roles — every role the platform reports, including ones it assigned itself. The
   * same shape an entity's securable expand carries, so the reconcile engine takes either.
   */
  getSecurableAsync(resource: ResolvedResource): Promise<ISecurable>;

  /**
   * Applies wire-ready mutations in array order, in as few requests as the transport allows,
   * sent one after another. One result per op, correlated by token; a failed op is a
   * `failure` result, never a rejection, so one bad grant cannot hide the fate of the rest.
   *
   * `signal` is checked before each request, the first included. Once aborted, whatever has
   * not been sent is `notSent`; a request already sent completes and is reported.
   *
   * When a request itself fails, its ops are `unknown` and every later one is `notSent`. The
   * implementation must stop there: if the lost request held a break, a later grant would
   * land on the parent.
   */
  executeBatchAsync(
    ops: readonly IdentityBatchOperation[],
    options?: { readonly signal?: AbortSignal },
  ): Promise<readonly IdentityBatchResult[]>;
}
