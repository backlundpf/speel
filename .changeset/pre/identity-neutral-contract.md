---
"@speel/core": minor
"@speel/identity": minor
"@speel/pnpjs": minor
"@speel/react": minor
---

`@speel/identity` no longer names, encodes or works around SharePoint. It has neutral words for resources and permissions, and `@speel/pnpjs` adds SharePoint's own names, type-checked. Breaking, with no aliases. Upgrade every `@speel/*` package together; no list, column or migration changes.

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
