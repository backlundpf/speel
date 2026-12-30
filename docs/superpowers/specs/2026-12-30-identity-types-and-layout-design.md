# `@speel/identity`: fewer duplicate types, grouped source — design

Branch: `refactor/identity-types-and-layout`. Package: `@speel/identity`. One spec/plan
cycle, one PR, one `minor` changeset. Status: approved.

## Intent

The package grew file by file. A few shapes are now declared twice, and all 27 source files
sit flat in `src/`. Clean up both, so a reader finds a type once and finds it near its use.

**Goals:** each duplicated shape has one declaration; `PlannedOperation` is a discriminated
union; like files share a folder, as in `@speel/core`; `src/index.ts` stays the one public
entry point, with explicit exports.

**Non-goals:** behavior changes; reorganizing `test/`; merging helpers that merely resemble
each other (the three promise memos); changes to other packages.

**Anti-goals:** a consolidation harder to read than the duplicates it replaces.

## Approaches

1. **One generic operation union** behind `IdentityOperation` and `PlannedOperation`.
   Rejected: it needs generics and three helper types to save a few lines, and renames
   public discriminants.
2. **Keep the two types, fix each in place.** Picked. They serve different jobs: staged work
   with loose references, and a plan a UI can render.

## Types

- **`IdentityOperation`** is unchanged.
- **`PlannedOperation`** keeps its `kind` values. Grants and revokes require their fields:

  ```ts
  export type PlannedOperation =
    | { kind: "break" }
    | { kind: "reset" }
    | { kind: "grant" | "revoke"; principal: Principal; role: string };
  ```

  `break` and `reset` are separate members so that excluding both narrows to the third.

- **`RoleUpdate` merges into `RoleDefinitionChanges`**, which becomes the stricter union: a
  whole `permissions` set or `add`/`remove`, never both. `RoleUpdate` is no longer exported.
  The runtime check in `roles.update` stays.
- **`roles.create` / `roles.clone`** take `Omit<RoleDefinitionSpec, "name">` and
  `Omit<RoleDefinitionCloneSpec, "name">` instead of inline copies.
- **`toRoleDefinition`** has one copy.
- **`ResourcePermissions.assignments()`** goes through `materializeSPRoleAssignments` and
  `asRoleAssignments` instead of its own mapping. It then also reads bindings wrapped in
  `{ results: [...] }`, as `securable()` does: the one runtime difference for a provider that
  returns an array, as `IIdentityProvider` requires.
- **The `SpeelEntity` augmentation** extends `ISecurable`.
- **`RoleAssignment`** moves from `PermissionManager.ts` to `permissionTypes.ts`: four modules
  share it.

Left alone because they only look alike: `IdentityBatchOperation` (resolved ids for the
provider), `SPRoleAssignment` (SharePoint's shape), `AssociatedGroupRecords`, and
`EntityUserSettingsStoreOptions`.

## Layout

```
src/
  index.ts  augmentation.ts  errors.ts  refs.ts
  SpeelIdentity.ts  initSpeelIdentity.ts  IdentityDbContext.ts  IdentityOptionsBuilder.ts
  Principals/     UserManager  GroupManager  PrincipalResolver  mapPrincipal
  Roles/          RoleManager  RoleDefinitionSet  roleDefinitions
  Permissions/    PermissionManager  PermissionKind  permissionTypes  resources
                  ResourceResolver  securableExpand  reconcile
  Authorization/  AuthorizationService  PolicyBuilder
  Save/           IdentityChangeQueue
  Settings/       UserSetting  userSettingsStore
  providers/      IIdentityProvider
  testing/        (unchanged)
```

`Roles/roleDefinitions.ts` is new: `RoleDefinition`, `RoleDefinitionSpec`,
`RoleDefinitionCloneSpec`, `RoleDefinitionChanges`, and `toRoleDefinition`. No barrel files in
the folders.

## Compatibility

Breaking at the type level only: `RoleUpdate` is gone; code that builds a grant or revoke
`PlannedOperation` without a principal or role stops compiling; and so does code that reads
`principal` or `role` before checking `kind`. Readers that handle `break` and `reset` first
compile unchanged. Deep imports were never possible (`exports` lists `.` and `./testing`).
