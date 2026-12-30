# @speel/identity

## 0.1.0-beta.11

### Minor Changes

- f16d0d6: `@speel/identity` no longer names, encodes or works around SharePoint. It has neutral words for resources and permissions, and `@speel/pnpjs` adds SharePoint's own names, type-checked. Breaking, with no aliases. Upgrade every `@speel/*` package together; no list, column or migration changes.

  | Before                                         | After                                                      |
  | ---------------------------------------------- | ---------------------------------------------------------- |
  | `web`, `list`, `itemIn` from `@speel/identity` | the same names from `@speel/pnpjs`                         |
  | `item(entity)`                                 | the entity itself                                          |
  | `.onWeb()`, `.onList(title)`                   | omit it, or `.on(list(title))`                             |
  | `ctx.resource` as `web`, `list` or `item`      | `root`, `source` or `row`, with `.source` for `.list`      |
  | `asRoleAssignments(x.RoleAssignments)`         | `x.RoleAssignments`                                        |
  | `a.Member`, `a.RoleDefinitionBindings`         | `a.member`, `a.roles`                                      |
  | `materializeSPRoleAssignments(raw)`            | `toSecurable(record).RoleAssignments`, from `@speel/pnpjs` |
  | `SYSTEM_ROLES` from `@speel/identity`          | the same name from `@speel/pnpjs`                          |
  | `diffSecurable(a, d)`, `planOperations(a, d)`  | add `{ ignoreRoles: SYSTEM_ROLES }`                        |
  | `roles.getByType(5)`, `RoleTypeKind`           | `roles.getByKind("administrator")`, `Kind`                 |
  | `effectivePermissions()` as a mask             | a `ReadonlySet` of permission names                        |
  | `clearSubscopes`                               | `resetDescendants`                                         |
  | `saveChangesAsync({ maxBatchSize })`           | remove it; the provider sizes its requests                 |
  | `hasPermission(kind, undefined)`               | omit the argument, or pass `root()`                        |

  The `maxBatchSize` row is about `identity.saveChangesAsync`; the context's own option is unchanged. An options object passed through a variable still compiles with `maxBatchSize` or `clearSubscopes` in it when it also has a valid key, and the old key is ignored: search for both names. The `ctx.resource` row is about its `kind` in a policy predicate, and `.source` is a list handle, so the title is `.source.value` when `.source.kind` is `title`. Descriptors written by hand change the same way; prefer `list(title)` and its siblings. `EffectiveBasePermissions` is gone from entities (it never had a loader; ask `authorization` instead), and so are the types `SPRoleAssignment` and `BasePermissions`.

  **New**

  - Every API that takes a resource takes an entity type (`hasPermission("create", Contract)`), an entity, `row(Contract, 7)` or `root()`. A type bound to its list by id works too.
  - `read`, `create`, `update` and `delete` are permission names, beside `managePermissions`. SharePoint's names, such as `manageLists`, exist when `@speel/pnpjs` is in the compilation.
  - A lost request no longer hides what landed. `saveChangesAsync` throws `IdentitySaveException` with the `applied` count, and each failure has an `outcome`: `failed` did not apply, `unknown` may have, `notSent` never left. Nothing is re-staged, and nothing is sent after a lost request. Read the current state before repeating an `unknown`; a `notSent` is safe to repeat once what came before it is settled. A failed `applySecurables` result carries the same `failures`, and its message suggests missing permission only when an operation was refused.

  **Changed behavior**

  - `applySecurables` and `applySecurable` no longer reject when a request is lost. They resolve with `ok: false`, so an app that relied on `catch` must check the result.
  - `diffSecurable` and `planOperations` throw when `HasUniqueRoleAssignments` is missing, as they do for `RoleAssignments`. A securable read without it used to count as inheriting. A read in which some holder's roles are missing leaves `RoleAssignments` undefined, so it is refused too.
  - `SYSTEM_ROLES` includes `Web-Only Limited Access`, which SharePoint assigns at the web by itself.
  - An app's own `addSpecialExpand` handler that used `expandPaths` or `selectPaths` has no replacement on SharePoint: `SharePointProvider` refuses any provider source but its own.
  - `usePermission` and `useAuthorized`: passing an undefined resource means it is still loading, and gives `{ allowed: false, ready: false }` instead of the root's answer. `allowed` is also false while a new question is being asked.
  - `toSiteGroup` no longer sets `PrincipalType`, and `toSiteUser`, `toSiteGroup` and `toPrincipal` read the key from `Id` only, not `ID`.
  - `AssociatedGroups` gets its members from the provider package; with `@speel/pnpjs` they are still `owners`, `members` and `visitors`.

  **For tests**

  - The strings in `FakeIdentityProvider`'s `calls` and `reads` changed with `resourceKey`: `list:Tags` is `title:Tags`, `item:Tags:5` is `row:title:Tags:5`, and `web` is `root`. No type error points at them. A positive assertion fails, but a negative one, such as `not.toContain("breakInheritance:web:true:false")`, keeps passing and proves nothing.
  - `seedExpandPayload(list, id, "RoleAssignments", payload)` takes the neutral shape, `{ RoleAssignments: [{ member, roles }], HasUniqueRoleAssignments }`. SharePoint's own array still compiles but reads as not loaded; `seedSecurable` builds the right one.
  - `FakeIdentityProvider` knows permissions only by name, so `create` and `addListItems` are unrelated there although SharePoint grants both from one permission: seed the name the code asks for. The settings store's `canWrite` now asks for `create` on `UserSetting`.
  - `seedAssociatedGroups` needs every name, `null` for a group the site lacks, and reading associated groups before seeding them rejects.
  - `web()`, `list()`, `itemIn()` and `root()` can be passed to the fake's seed methods. `chunkSize`, `loseChunk`, `onChunk` and `callerRoleOnBreak` are new, `seedRoleAssignments` takes `{ member, roles }`, `seedRoleDefinition` takes a `Kind`, and the default user's login is a plain `test@x.com`.
  - `FakeStorageProvider.seedExpandPayload` throws for a row that does not exist, and the fake refuses an expand from a provider source other than the principal keys and `roleAssignments`.

  **For provider authors**

  - `IIdentityProvider`: a `ResolvedResource` is a `root`, a `source` or a `row`, whose `source` is one of core's list handles, by title or by id. `getRoleAssignmentsAsync` and `hasPermission` are gone. `getSecurableAsync` returns `{ member, roles }` assignments, `getEffectivePermissionsAsync` returns a set of names, and `executeBatchAsync` gets every operation at once with a `signal`, sizes its own requests, and can answer `unknown` and `notSent`. `callerRoleOnBreak` is new and optional. `getAssociatedGroupsAsync` answers every name, with `null` for a group the site lacks. Records must spell the key `Id`, group records must carry their own `PrincipalType`, and role records a `Kind` in place of `RoleTypeKind`.
  - `IStorageProvider`: `expandPaths` and `selectPaths` are gone from `IExpandSpec` and `IExpandClause`. A special expand names a provider source instead, on `source`, and the provider puts its answer in the record under the clause's `navColumn`. Serve `roleAssignments` for `@speel/identity`'s expand, and throw for a key you do not serve; the conformance suite now checks that for an expand.

- edecc88: Types that were declared twice now have one declaration. Breaking, at the type level only:

  - `RoleUpdate` is gone; use `RoleDefinitionChanges`, which now rejects `permissions` together with `add`/`remove`.
  - `PlannedOperation` is a discriminated union: `principal` and `role` are required on a `grant` or `revoke` and absent on a `break` or `reset`. Check `kind` before reading them (`op.kind === "grant" || op.kind === "revoke"`): reading `op.principal` or `op.role` from an unnarrowed operation no longer compiles. Code that builds a grant or revoke must pass both.

  `permissions.for(resource).assignments()` also reads role bindings that arrive wrapped as `{ results: [...] }`, as `securable()` already did.

### Patch Changes

- Updated dependencies [f16d0d6]
  - @speel/core@0.1.0-beta.11

## 0.1.0-beta.10

### Patch Changes

- cebd3f1: Sort planOperations revokes and grants by principal and role so plans are independent of SharePoint's assignment read order.
- @speel/core@0.1.0-beta.10

## 0.1.0-beta.9

### Minor Changes

- 2f8a52a: `groups.create(title, { owner })` sets the new group's owner (a user or a group) before returning, and `groups.setOwner(group, owner)` sets it later. The owner is resolved first, so a bad owner ref fails with nothing created; an owner failure after the group exists rejects with `GroupOwnerNotSetException`, carrying the created group, so a caller finishes with `setOwner` rather than creating again. `IIdentityProvider` gains `setGroupOwnerAsync`, a required member: a third-party identity provider must implement it; `FakeIdentityProvider` gains `failNext(op)` to make one immediate call fail.
- 2f8a52a: `identity.permissions.for(resource).securable()` reads any resource's permission snapshot — unique or inheriting, and every assignment — in the shape the reconcile engine takes, so `diffSecurable`/`planOperations`/`applySecurables` work on a web, a list or an item by id (a folder, for one), not only on an entity read with the securable expand. `IIdentityProvider` gains `getSecurableAsync`, a required member: a third-party identity provider must implement it; `FakeIdentityProvider.seedResourceSecurable` states a resource's snapshot, and applied break/grant/revoke/reset operations now update it.

### Patch Changes

- Updated dependencies [2f8a52a]
- Updated dependencies [c15249a]
  - @speel/core@0.1.0-beta.9

## 0.1.0-beta.8

### Minor Changes

- 06ac5f8: Group members and owner load through the include tree (#129), and reading every group's members no longer fails when one group's membership is hidden (#128).

  - `@speel/core`: new canonical shape `SiteGroupMember` (`GroupId`, `UserId`) on the `siteGroupMembers` provider source. `SiteGroup` gains `Members` (inverse collection over it), `Owner` (a `Principal`, over `OwnerId`) and `CanCurrentUserViewMembership`. `include((g) => g.Members).thenInclude((m) => m.User)` loads a group's users; a group whose membership the current user may not see loads `Members: []` with the flag `false`.
  - `@speel/pnpjs`: serves `siteGroupMembers` from batched `sitegroups(n)/users` reads (by `GroupId` only; a hidden group's 403 yields no rows without failing the others), projects `OwnerId` and `CanCurrentUserViewMembership` on `siteGroups` reads, and reads principals by id as chunked filtered reads instead of one request per id.
  - `@speel/identity`: `IdentityDbContext` declares `siteGroupMembers`. `groups.members()` and `groups.allWithMembers()` read through the context; `allWithMembers()` returns a hidden group with `members: []`, and `members()` throws for one. `groupsFor()`, `associated()` and `create()` return groups carrying `OwnerId` and the flag, read through the `siteGroups` set.
  - **Breaking:** `IIdentityProvider.getGroupMembersAsync` and `getGroupsWithMembersAsync` are removed — membership reads go through the storage provider's `siteGroupMembers` source. Custom identity providers drop both methods.
  - **Breaking (testing):** `IProviderConformanceHarness` gains a required `groupMembership()` fixture — a visible group with members (and optionally an empty one), found without the provider under test.

### Patch Changes

- Updated dependencies [4211ef0]
- Updated dependencies [06ac5f8]
  - @speel/core@0.1.0-beta.8

## 0.1.0-beta.7

### Patch Changes

- Updated dependencies [fba9a90]
  - @speel/core@0.1.0-beta.7

## 0.1.0-beta.6

### Minor Changes

- b532be9: Table views no longer offer actions the user can't save (#105). `UserSettingsStore` gains an optional `canWrite()`; `identity.settings` answers it from the user's add permission on the settings list, read once per identity (and retried after a failed read), and `createEntityUserSettingsStore` takes it as an option. `TableViewStore` gains an optional `canSave()`, which the settings-backed view store answers from `canWrite`; both default to yes when omitted. `useTableViews` exposes `canSaveViews` and `canSetStartingView`, and `canEditActive` now also needs `canSaveViews` for a personal view, so a view the user can't save offers no Save, Rename or Delete and keeps column tweaks for the session. The picker hides Save as new view, Publish and Unpublish when views can't be saved, and offers Start on this view on any saved view, shared ones included, when the setting can be written. A failed check counts as no and never breaks the picker.

### Patch Changes

- @speel/core@0.1.0-beta.6

## 0.1.0-beta.5

### Patch Changes

- @speel/core@0.1.0-beta.5

## 0.1.0-beta.4

### Patch Changes

- Updated dependencies [ec04f47]
  - @speel/core@0.1.0-beta.4

## 0.1.0-beta.3

### Patch Changes

- Updated dependencies [74d9aea]
- Updated dependencies [1f75380]
- Updated dependencies [7e20c89]
  - @speel/core@0.1.0-beta.3

## 0.1.0-beta.2

### Patch Changes

- 9472f21: `applySecurables` now leaves a newly broken securable holding exactly what the plan grants. A no-copy break makes SharePoint give the calling user Full Control, which the apply never revoked. It now revokes that assignment in one follow-up save after the grants, unless the plan grants the caller that role. The caller and the Full Control role (found by role type, so localised names work) are resolved once per apply, before anything is sent. A securable whose own operations did not all land keeps the caller's assignment, so a re-run can still converge it.
- Updated dependencies [eed7911]
- Updated dependencies [eed7911]
  - @speel/core@0.1.0-beta.2
