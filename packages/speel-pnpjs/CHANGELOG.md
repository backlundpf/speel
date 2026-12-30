# @speel/pnpjs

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

### Patch Changes

- 37fd7ba: `groups.create(title, { owner })` and `groups.setOwner(group, owner)` now work when the owner is a group, such as the site's Owners. SharePoint used to accept the change without making it, so the group stayed with whoever created it while speel reported success. The owner is now read back, and a change SharePoint did not make rejects: `create` with `GroupOwnerNotSetException`, `setOwner` with the reason. An app that set group owners through CSOM itself can stop.

  Groups created before this with a group as `owner` still belong to their creator. Set them again with `setOwner`.

- Updated dependencies [f16d0d6]
- Updated dependencies [edecc88]
  - @speel/core@0.1.0-beta.11
  - @speel/identity@0.1.0-beta.11
  - @speel/migrations@0.1.0-beta.11

## 0.1.0-beta.10

### Patch Changes

- 4a3103f: Observe every rejected read in a batched read so failures after the first do not escape as unhandled rejections.
- Updated dependencies [cebd3f1]
  - @speel/identity@0.1.0-beta.10
  - @speel/core@0.1.0-beta.10
  - @speel/migrations@0.1.0-beta.10

## 0.1.0-beta.9

### Minor Changes

- 2f8a52a: `DbSet.getFolderIdAsync(path)` returns a folder's list-item id (or `null` when no folder is at that path), so a folder can be addressed wherever an item is taken — `itemIn(list, id)` permissions, for one. `IFileSystem` gains `getFolderIdAsync`; the PnPjs provider and the core fake implement it, and the provider conformance suite checks it. A third-party storage provider that implements `IFileSystem` must add `getFolderIdAsync`: until it does, `hasFileSystem` is false for it and every folder and file operation refuses it.
- 2f8a52a: `groups.create(title, { owner })` sets the new group's owner (a user or a group) before returning, and `groups.setOwner(group, owner)` sets it later. The owner is resolved first, so a bad owner ref fails with nothing created; an owner failure after the group exists rejects with `GroupOwnerNotSetException`, carrying the created group, so a caller finishes with `setOwner` rather than creating again. `IIdentityProvider` gains `setGroupOwnerAsync`, a required member: a third-party identity provider must implement it; `FakeIdentityProvider` gains `failNext(op)` to make one immediate call fail.
- 2f8a52a: `identity.permissions.for(resource).securable()` reads any resource's permission snapshot — unique or inheriting, and every assignment — in the shape the reconcile engine takes, so `diffSecurable`/`planOperations`/`applySecurables` work on a web, a list or an item by id (a folder, for one), not only on an entity read with the securable expand. `IIdentityProvider` gains `getSecurableAsync`, a required member: a third-party identity provider must implement it; `FakeIdentityProvider.seedResourceSecurable` states a resource's snapshot, and applied break/grant/revoke/reset operations now update it.

### Patch Changes

- 2f8a52a: Permission reads (`securable()`, `assignments()`, `effectivePermissions`/`hasPermission`) no longer come from the browser's HTTP cache. PnP revalidates GETs by ETag, and a permission change does not change an item's or list's ETag, so a re-read right after breaking inheritance or granting could return the state from before the change.
- Updated dependencies [2f8a52a]
- Updated dependencies [2f8a52a]
- Updated dependencies [c15249a]
- Updated dependencies [2f8a52a]
  - @speel/core@0.1.0-beta.9
  - @speel/identity@0.1.0-beta.9
  - @speel/migrations@0.1.0-beta.9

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
  - @speel/identity@0.1.0-beta.8
  - @speel/migrations@0.1.0-beta.8

## 0.1.0-beta.7

### Minor Changes

- fba9a90: Folders: `DbSet.ensureFoldersAsync(paths)` creates many folders and returns one result per path, in input order, so one bad path never costs the others theirs (#118). With `@speel/pnpjs`, folders at the same depth go out together in one `$batch` (chunked at 100), so round trips scale with folder depth, not folder count. A failure is reported per path: `invalidPath`, `requestFailed` (with the folder's HTTP `status`; when a whole batch request fails there is no per-folder status and the batch error is the `cause`), `notAFolder` (the name is taken by a file or other non-folder item — SharePoint reports that the same way as an existing folder, so each collision is confirmed with one batched `Exists` read), `parentFailed` (an ancestor failed; `cause` is its error) or `noResult`. Folders created before a failure stay; re-running the call is the recovery. An existing folder is now recognized by SharePoint's language-neutral error code rather than English message text, so re-runs also work for non-English users; error messages carry SharePoint's own text instead of the PnPjs request wrapper. New standard outcome type: `Result<T>` (`{ ok, value?, errors? }`, with `ok` deciding which is present), `IError` (`code`, `message`, `target`, `status`, `cause`), the `Result.ok` / `Result.fail` / `Result.unwrap` helpers, and `OperationFailedException` for turning a failed result into a throw. Breaking for custom providers: `IFileSystem.ensureFoldersAsync` now returns `ReadonlyMap<string, Result<string>>` and reports a path's failure in its result instead of throwing (`FolderErrorCode` names the codes). `ensureFolderAsync` now throws `OperationFailedException` when the server refuses the folder, instead of the provider's raw error, and also when a provider returns no result for the path (code `noResult`), where it threw `InvalidOperationException` before. `add({ folder })` reports every folder that could not be ensured in one `DbUpdateException` whose `innerErrors` are every `IError` those folders reported.

### Patch Changes

- Updated dependencies [fba9a90]
  - @speel/core@0.1.0-beta.7
  - @speel/identity@0.1.0-beta.7
  - @speel/migrations@0.1.0-beta.7

## 0.1.0-beta.6

### Patch Changes

- Updated dependencies [b532be9]
  - @speel/identity@0.1.0-beta.6
  - @speel/core@0.1.0-beta.6
  - @speel/migrations@0.1.0-beta.6

## 0.1.0-beta.5

### Patch Changes

- @speel/core@0.1.0-beta.5
  - @speel/identity@0.1.0-beta.5
  - @speel/migrations@0.1.0-beta.5

## 0.1.0-beta.4

### Patch Changes

- Updated dependencies [ec04f47]
  - @speel/core@0.1.0-beta.4
  - @speel/identity@0.1.0-beta.4
  - @speel/migrations@0.1.0-beta.4

## 0.1.0-beta.3

### Patch Changes

- 74d9aea: Docs: every topic page is back within the 100–250 line budget. New pages: core `loading.md` (include / thenInclude / expand), `files.md` (the `SpeelDocument` shape, folders, uploads, file and folder operations) and `shapes.md` (`@JsonShape`); react `fields.md` (composition, headless fields, people picker, shape editing), `table-filtering.md` (sort, filter, search) and `table-export.md` (CSV, Excel, print). Canonical examples no longer redeclare `Id` on `SpeelEntity` subclasses and mark a re-pointed `Author` and `onModelCreating` `override`, so they compile under `noImplicitOverride`. The pnpjs README explains how a `file:` dependency bundles a second `@pnp/sp` copy and how to avoid it.
- Updated dependencies [74d9aea]
- Updated dependencies [1f75380]
- Updated dependencies [7e20c89]
  - @speel/core@0.1.0-beta.3
  - @speel/identity@0.1.0-beta.3
  - @speel/migrations@0.1.0-beta.3

## 0.1.0-beta.2

### Minor Changes

- cefb352: `alterField` can change a column's type, new fields join the default view, and narrowing type changes are flagged.

  - **`@speel/pnpjs`:** when an `alterField` spec's SharePoint type differs from the column's live type (Text → Note, Note → Text, Choice → MultiChoice, …), the schema provider rewrites the column's `SchemaXml`, keeping its `ID`, `SourceID`, `Name` and `StaticName`, instead of sending a MERGE that SharePoint rejects. The type change runs on its own after the wave's batch. `addField` now adds the column to the list's default view (`AddFieldToDefaultView`) unless the spec sets `addToDefaultView: false` or `hidden: true`.
  - **`@speel/migrations`:** field builders accept the creation-only options `hidden` and `addToDefaultView`. `spFieldTypeOf`, `alterFieldDataLoss` and `annotateDataLoss` are exported. A narrowing type change (Note → Text truncates values to 255 characters; Text → Number, MultiChoice → Choice and similar may drop values) sets `PlanStep.warning`, and at apply time the step's `step-start`/`step-done` events carry `warning`, `MigrateResult.log` gets a `warn …` line and `console.warn` logs it. The step still runs. The snapshot now records SharePoint type names (`Note`, `MultiChoice`, …) for added fields and moves `typeAsString` on `alterField`.
  - **`@speel/migrations-cli`:** `add` prints a stderr warning for each generated step that may lose data and marks it in the generated file with a `// May lose data: …` comment. `SnapshotDiff` gains `warnings`.
  - **`@speel/react`:** the migrations dashboard shows a `⚠ May lose data` line under a warned step in the run log (mirrored with `console.warn`), and a "may lose data" badge with the reason in the preview panel. New accent token `--speel-accent-warn`.

- 9472f21: People search can use Microsoft Graph as a second source. Pass `graph` (any function that performs a Graph GET and returns the JSON body, such as an `MSGraphClientV3` adapter) to `useSharePointIdentity` or `new SharePointIdentityProvider(sp, { graph })`. `searchPrincipalsAsync` then also finds Entra ID users whose name starts with every typed word in any order ("John Smith", "Smith, John", "Smi Jo"), or whose login or email starts with a single typed word. People-picker results keep their ranking first, Graph results are de-duplicated by login, and `maxResults` applies after the merge. If the Graph call fails, search falls back to the picker. This needs the delegated `User.ReadBasic.All` permission. Without a `graph` source, behaviour is unchanged.

### Patch Changes

- Updated dependencies [cefb352]
- Updated dependencies [eed7911]
- Updated dependencies [eed7911]
- Updated dependencies [9472f21]
  - @speel/migrations@0.1.0-beta.2
  - @speel/core@0.1.0-beta.2
  - @speel/identity@0.1.0-beta.2
