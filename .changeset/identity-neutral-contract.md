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

The `maxBatchSize` row is about `identity.saveChangesAsync`; the context's own option is unchanged. `EffectiveBasePermissions` is gone from entities (it never had a loader; ask `authorization` instead), and so are the types `SPRoleAssignment` and `BasePermissions`.

**New**

- Every API that takes a resource takes an entity type (`hasPermission("create", Contract)`), an entity, `row(Contract, 7)` or `root()`. A type bound to its list by id works too.
- `read`, `create`, `update` and `delete` are permission names, beside `managePermissions`. SharePoint's names, such as `manageLists`, exist when `@speel/pnpjs` is in the compilation.
- A lost request no longer hides what landed. `saveChangesAsync` throws `IdentitySaveException` with the `applied` count, and each failure has an `outcome`: `failed` did not apply, `unknown` may have, `notSent` never left. Nothing is re-staged, and nothing is sent after a lost request. Read the current state before repeating an `unknown`; a `notSent` is safe to repeat once what came before it is settled. A failed `applySecurables` result carries the same `failures`, and its message suggests missing permission only when an operation was refused.

**Changed behavior**

- `usePermission` and `useAuthorized`: passing an undefined resource means it is still loading, and gives `{ allowed: false, ready: false }` instead of the root's answer. `allowed` is also false while a new question is being asked.
- `toSiteGroup` no longer sets `PrincipalType`, and `toSiteUser`, `toSiteGroup` and `toPrincipal` read the key from `Id` only, not `ID`.
- `AssociatedGroups` gets its members from the provider package; with `@speel/pnpjs` they are still `owners`, `members` and `visitors`.

**For tests**

- `FakeIdentityProvider` knows permissions only by name, so `create` and `addListItems` are unrelated there although SharePoint grants both from one permission: seed the name the code asks for. The settings store's `canWrite` now asks for `create` on `UserSetting`.
- `seedAssociatedGroups` needs every name, `null` for a group the site lacks, and reading associated groups before seeding them rejects.
- `web()`, `list()`, `itemIn()` and `root()` can be passed to the fake's seed methods. `chunkSize`, `loseChunk`, `onChunk` and `callerRoleOnBreak` are new, `seedRoleAssignments` takes `{ member, roles }`, `seedRoleDefinition` takes a `Kind`, and the default user's login is a plain `test@x.com`.
- `FakeStorageProvider.seedExpandPayload` throws for a row that does not exist.

**For provider authors**

- `IIdentityProvider`: a `ResolvedResource` is a `root`, a `source` or a `row`, whose `source` is one of core's list handles, by title or by id. `getRoleAssignmentsAsync` and `hasPermission` are gone. `getSecurableAsync` returns `{ member, roles }` assignments, `getEffectivePermissionsAsync` returns a set of names, and `executeBatchAsync` gets every operation at once with a `signal`, sizes its own requests, and can answer `unknown` and `notSent`. `callerRoleOnBreak` is new and optional. Records must spell the key `Id`, group records must carry their own `PrincipalType`, and role records a `Kind` in place of `RoleTypeKind`.
- `IStorageProvider`: `expandPaths` and `selectPaths` are gone from `IExpandSpec` and `IExpandClause`. A special expand names a provider source instead, on `source`, and the provider puts its answer in the record under the clause's `navColumn`. Serve `roleAssignments` for `@speel/identity`'s expand, and throw for a key you do not serve.
