import "./augmentation.js";

export { initSpeelIdentity } from "./initSpeelIdentity.js";
export { SpeelIdentity } from "./SpeelIdentity.js";
export type { IIdentitySaveOptions } from "./SpeelIdentity.js";
export { IdentityOptionsBuilder } from "./IdentityOptionsBuilder.js";
export type { IIdentityOptions } from "./IdentityOptionsBuilder.js";
export { IdentityDbContext } from "./IdentityDbContext.js";
export { GroupOwnerNotSetException, IdentitySaveException } from "./errors.js";
export type { IdentityOperationFailure, IdentitySaveResult } from "./errors.js";
export type { GroupRef, PrincipalRef, RoleRef, UserRef } from "./refs.js";

// Principals. The shapes are core's canonical entities; identity declares the sets over them.
export { Principal, SiteUser, SiteGroup, SiteGroupMember } from "@speel/core";
export { UserManager } from "./Principals/UserManager.js";
export { GroupManager } from "./Principals/GroupManager.js";
export type {
  AssociatedGroups,
  GroupMembership,
} from "./Principals/GroupManager.js";
export { PrincipalResolver } from "./Principals/PrincipalResolver.js";
export {
  toPrincipal,
  toSiteGroup,
  toSiteUser,
} from "./Principals/mapPrincipal.js";

// Roles
export { RoleManager } from "./Roles/RoleManager.js";
export { RoleDefinitionSet } from "./Roles/RoleDefinitionSet.js";
export type {
  RoleDefinition,
  RoleDefinitionChanges,
  RoleDefinitionCloneSpec,
  RoleDefinitionSpec,
  RoleKind,
  RoleKindNames,
} from "./Roles/roleDefinitions.js";

// Permissions
export {
  PermissionManager,
  ResourcePermissions,
} from "./Permissions/PermissionManager.js";
export type { BreakInheritanceOptions } from "./Permissions/PermissionManager.js";
export type { PermissionKind } from "./Permissions/PermissionKind.js";
export type {
  BasePermissions,
  ISecurable,
  RoleAssignment,
  SPRoleAssignment,
} from "./Permissions/permissionTypes.js";
export {
  item,
  itemIn,
  list,
  resourceKey,
  web,
} from "./Permissions/resources.js";
export type { ResolvedResource, ResourceRef } from "./Permissions/resources.js";
export { ResourceResolver } from "./Permissions/ResourceResolver.js";
export {
  asRoleAssignments,
  materializeSPRoleAssignments,
  SECURABLE_EXPAND,
  securableExpand,
} from "./Permissions/securableExpand.js";
export {
  applySecurable,
  applySecurables,
  diffSecurable,
  planOperations,
  SYSTEM_ROLES,
} from "./Permissions/reconcile.js";
export type {
  ApplyResult,
  DesiredPermissions,
  PlannedOperation,
  SecurableDifference,
  SecurablePlan,
  SecurableReport,
} from "./Permissions/reconcile.js";

// Authorization
export { AuthorizationService } from "./Authorization/AuthorizationService.js";
export { PolicyBuilder } from "./Authorization/PolicyBuilder.js";
export type {
  Policy,
  PolicyContext,
  PolicyRequirement,
} from "./Authorization/PolicyBuilder.js";

// Staged changes
export {
  IdentityChangeQueue,
  isResourceOperation,
} from "./Save/IdentityChangeQueue.js";
export type {
  IdentityOperation,
  ResourceOperation,
} from "./Save/IdentityChangeQueue.js";

// User settings
export { UserSetting, USER_SETTINGS_LIST } from "./Settings/UserSetting.js";
export {
  createLocalUserSettingsStore,
  createEntityUserSettingsStore,
} from "./Settings/userSettingsStore.js";
export type {
  EntityUserSettingsStoreOptions,
  UserSettingsStore,
} from "./Settings/userSettingsStore.js";

// Provider seam
export type {
  AssociatedGroupRecords,
  IIdentityProvider,
  IdentityBatchOperation,
  IdentityBatchResult,
} from "./providers/IIdentityProvider.js";
