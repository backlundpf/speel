# `@speel/identity`: a platform-neutral contract — design

Branch: `refactor/identity-neutral-contract`. Packages: `@speel/identity`, `@speel/pnpjs`,
`@speel/core` (the expand seam only), `@speel/react` (hook types). One PR, one `minor`
changeset. Status: implemented. Where the code differs, the code and the changeset win.

## Intent

`@speel/identity` is meant to be platform-agnostic, with the SharePoint identity provider in
`@speel/pnpjs` behind `IIdentityProvider`. No PnPjs code crossed that line, but SharePoint's
vocabulary, wire shapes and rules did. Move them to the provider's side.

**Goals**

- Nothing in `packages/speel-identity/src` names, encodes or works around SharePoint.
- An app can ask and change permissions with neutral words alone.
- SharePoint's full vocabulary stays available and type-checked, from `@speel/pnpjs`.
- Behavior against SharePoint does not change, except that a save whose batch request fails
  outright now reports what landed (see Batching).

**Non-goals**

- Building a second provider. The fake is the only other implementation.
- Renaming core's `SiteUser`, `SiteGroup`, `PrincipalType`, `ctx.siteUsers`, or its "list"
  source. They are core's names; identity uses them as they are. Separate follow-up.
- Core's own save chunking (`ISaveChangesOptions.maxBatchSize`). Core updates entities and decides
  whether to continue after each chunk, so moving it changes save semantics. Separate follow-up.
- Deprecated aliases. This is a clean break under 0.x.

**Anti-goals**

- A generic `SpeelIdentity<TPlatform>` whose type parameter spreads through every signature.
- A neutral permission list that guesses at platforms nobody has asked for.

## Approaches

1. **Move behavior and wire shapes only**; keep `web()`, `list()` and the 35 names. Smallest,
   but identity would still speak SharePoint.
2. **Neutral identity, vocabulary supplied by the provider package.** Picked: fixes both the
   rules and the words, and keeps SharePoint's full surface.
3. **Shrink identity to users, groups, policies and settings**; roles, permissions and
   reconcile move to a SharePoint package. A cleaner cut, but the staged queue, policies and
   the diff engine are already neutral and would be lost to any other provider.

## Design

### Resources

Identity addresses three things: everything (the root), a stored source, and one row.

```ts
export type ResourceRef =
  | { readonly kind: "root" }
  | { readonly kind: "source"; readonly source: IListHandle | EntityCtor }
  | { readonly kind: "row"; readonly source: IListHandle | EntityCtor; readonly id: number }
  | EntityCtor // an entity type: its source
  | IEntity; // an entity: its row

export const root = (): ResourceRef => ({ kind: "root" });
export const row = (type: EntityCtor, id: number): ResourceRef => …;

export type ResolvedResource =
  | { readonly kind: "root" }
  | { readonly kind: "source"; readonly source: IListHandle }
  | { readonly kind: "row"; readonly source: IListHandle; readonly id: number };
```

- Every API that takes a resource takes a `ResourceRef`, so `hasPermission("update", Contract)`,
  `hasPermission("update", contract)` and `permissions.for(contract)` all work. `item(entity)`
  goes: pass the entity.
- `ResourceResolver` turns types and entities into core handles, as late as it does today. A
  source bound by id now resolves, where it used to be refused; the provider handles both.
- Omitting the resource still means the root (for `authorize`, the policy's own scope first).
  `PolicyBuilder.onWeb()` and `onList()` go; `on()` stays.
- **Passing `undefined` is not omitting it.** Now that an entity is a resource,
  `hasPermission("update", contract)` with a row that has not loaded must not answer for the root.
  `hasPermission`, `effectivePermissions` and `authorize` use overloads, so a possibly undefined
  resource does not compile, and an explicit `undefined` throws. In the React hooks, where a row
  is often still loading, the type allows it and the answer is `{ allowed: false, ready: false }`.
- `resourceKey` is built on core's `sourceKey`, so `Contract` and `list("Contracts")` share one
  cache entry when the type is bound by that title.
- `@speel/pnpjs` exports `web()`, `list(title)` and `itemIn(title, id)`. They only build the
  neutral descriptors, so SharePoint needs no resource kinds of its own.

### Permissions

The names are an interface the provider package adds to, the way identity already augments
`SpeelEntity`:

```ts
// @speel/identity
export interface PermissionNames {
  read: true;
  create: true;
  update: true;
  delete: true;
  managePermissions: true;
}
export type PermissionKind = keyof PermissionNames;

// @speel/pnpjs
declare module "@speel/identity" {
  interface PermissionNames {
    viewListItems: true; // … the other 33; managePermissions is already there
  }
}
```

- A typo is still a compile error. SharePoint's names exist only when `@speel/pnpjs` is in the
  compilation. Its augmentation stays type-only, so identity remains an optional peer.
- `@speel/pnpjs` maps `read`, `create`, `update` and `delete` to `ViewListItems`,
  `AddListItems`, `EditListItems` and `DeleteListItems`. At the root these answer for the web's
  own mask.
- `getEffectivePermissionsAsync` returns `ReadonlySet<PermissionKind>`, and so does
  `authorization.effectivePermissions()`. The provider decodes its mask with PnP's helper.
  `BasePermissions` and `IIdentityProvider.hasPermission` leave identity.

### Role assignments

The names stay: `RoleAssignments`, `HasUniqueRoleAssignments` and `ISecurable` are generic enough.
What changes is what an assignment holds. SharePoint's `{ Member, RoleDefinitionBindings }` gives
way to the shape identity already uses everywhere else:

```ts
export interface RoleAssignment {
  member: Principal;
  /** Every role name the platform reports, including ones it assigned itself. */
  roles: string[];
}
export interface ISecurable {
  readonly RoleAssignments?: RoleAssignment[];
  readonly HasUniqueRoleAssignments?: boolean;
}
```

- `.expand((x) => x.RoleAssignments)`, `permissions.for(x).securable()`, `assignments()`,
  `DesiredPermissions` and passing an entity straight to `diffSecurable` all work as they do now.
- `SPRoleAssignment`, `materializeSPRoleAssignments` and `asRoleAssignments` go: there is no
  second shape left to convert from.
- **Platform-managed roles are transparent to identity.** Reads include them, such as
  SharePoint's "Limited Access", in `roles` like any other. Granting one is staged and sent like
  any other, and the platform's refusal comes back as that operation's failure.
- `SYSTEM_ROLES` moves to `@speel/pnpjs`. The diff still has to skip such roles: SharePoint puts
  Limited Access on every ancestor of a shared item, and a plan that revoked it could cut off
  access below. So the caller names them, in a required argument to both functions:
  `diffSecurable(actual, desired, { ignoreRoles: SYSTEM_ROLES })` and
  `planOperations(actual, desired, { ignoreRoles: SYSTEM_ROLES })`. Required, because forgetting
  it would be silent and harmful; a platform with no such roles passes `[]`.
- The `@speel/pnpjs` docs explain which roles SharePoint manages, that it refuses to grant them,
  how that error surfaces, and why the diff needs `SYSTEM_ROLES`.
- `getSecurableAsync` returns the neutral shape and is the provider's one read;
  `getRoleAssignmentsAsync` goes.
- `EffectiveBasePermissions` leaves `SpeelEntity`. It never had a loader.
- `undefined` still means not loaded, and the engine still refuses it at runtime.
- `@speel/pnpjs` exports `toSecurable(record)` for apps that read SharePoint's raw
  `RoleAssignments` payload themselves.

**How the expand reaches the wire.** Identity stops writing OData paths. Its expand names a
provider source, `{ kind: "provider", key: "roleAssignments" }`, and the storage provider answers
with both members in the neutral shape; identity types each `member` as `Principal`.
`IExpandSpec` gains an optional `source`, which travels on the `IExpandClause.source` that already
exists. A provider that does not serve the key throws, naming it, as for any provider source.
`SharePointProvider` adds the nested select and expand paths and reshapes the record on every read
path that accepts an expand; where it treats every provider-sourced expand as a person column
today, it checks the key first. `expandPaths` and `selectPaths` then have no user, and leave
core's contract.

`FakeStorageProvider` stays unaware of permissions: it returns whatever was seeded. A row with
nothing seeded reads as inheriting, with no assignments, as it does today.

### Roles

- `RoleDefinition.RoleTypeKind` (a number) becomes `Kind?: RoleKind`: the provider's stable,
  language-independent name for a role the platform defines, absent on custom roles. SharePoint's
  are `"administrator"`, `"editor"`, `"contributor"`, `"reader"` and so on.
  The names come from an augmentable interface, `RoleKindNames`, so `Kind` and `getByKind` are
  type-checked. Role names stay plain strings: custom roles can be called anything.
- `roles.getByType(5)` becomes `roles.getByKind("administrator")`.
- `roles.update` and `roles.delete` refuse any role that has a `Kind`.

### Groups

- `groups.associated()` keeps its name. Which groups it returns comes from an augmentable
  interface, `AssociatedGroupNames`, empty in identity; `@speel/pnpjs` adds `owners`, `members`
  and `visitors`. Each is a `SiteGroup` or `null`.
- Providers return group records with their own `PrincipalType`; `toSiteGroup` no longer
  stamps 8.
- `GroupManager` stops cutting group ids into chunks of 50. It reads them with the storage
  provider's `getItemsByIdsAsync`, which already sizes its own requests.
- `mapPrincipal` stops accepting `ID` for `Id`; providers send `Id`.

### What a break leaves behind

SharePoint gives the caller Full Control when inheritance is broken without a copy, and
`applySecurables` cleans that up. The cleanup stays in the engine, where its ordering and
partial-failure rules are tested. The knowledge moves: `IIdentityProvider` gains an optional
`readonly callerRoleOnBreak?: RoleKind`. SharePoint sets `"administrator"`. When
absent, there is no cleanup save and no lookup.

`breakInheritance`'s `clearSubscopes` becomes `resetDescendants`, and its documentation is
corrected: it makes everything below inherit again, not break.

### Batching

How many operations fit in one request is the provider's limit, so the provider does the
chunking. Identity orders and resolves the staged work, then hands over all of it in one call:

```ts
executeBatchAsync(
  ops: readonly IdentityBatchOperation[],
  options?: { readonly signal?: AbortSignal },
): Promise<readonly IdentityBatchResult[]>;

// IdentityBatchResult gains two outcomes beside success and failure:
| { readonly kind: "unknown"; readonly clientToken: string; readonly body?: string }
| { readonly kind: "notSent"; readonly clientToken: string }
```

- The provider sends chunks one after another, in array order, and checks `signal` before each.
  Once aborted, the remaining operations come back `notSent`.
- When a chunk's request itself fails, its operations are `unknown` (they may have applied) and
  every later one is `notSent`. The provider must stop there: if the lost chunk held a break, a
  later grant would land on the parent. It must not await that chunk's own promises, which PnPjs
  never settles. `SharePointFileSystem.batchedRequests` shows how, though it carries on to the
  next chunk and this must not.
- Identity reads the results in this order:
  1. Any `unknown`: throw `IdentitySaveException`, even if the signal was also aborted. Nothing
     is re-staged, since repeating an operation that may have applied is the caller's decision.
  2. Any `notSent`: the save was aborted. Re-stage everything that did not land and throw
     `SaveAbortedException`, as today.
  3. Any `failure`: throw `IdentitySaveException`, as today.
- `IdentityOperationFailure` gains `outcome: "failed" | "unknown" | "notSent"`, so a caller can
  tell what is safe to retry. `applied` counts what landed; today a lost request rejects with the
  transport error and that count is gone.
- `applySecurables` returns the same detail: a failed `ApplyResult` gains
  `failures: readonly IdentityOperationFailure[]`. Its message suggests missing permission only
  when an operation was refused; otherwise it says the connection failed and what is uncertain.
- `IIdentitySaveOptions.maxBatchSize` goes; `signal` stays. `SharePointIdentityProvider` uses the
  package's shared `BATCH_REQUEST_LIMIT` in place of its own copy.

### What stays

- Adding a member by login and removing by id. The reason is neutral: the person being added
  may have no record yet.
- The save's phase order (break, revoke, grant, reset), the queue, policies, and settings.
- `UserSetting` as a list-mapped entity: that is core's vocabulary. Its `canWrite` asks
  `hasPermission("create", UserSetting)`.
- Function names `diffSecurable`, `planOperations`, `applySecurable(s)`.

Comments, error messages, `package.json` and the README are reworded to match.

## Keeping it this way

A test in `@speel/identity` scans `src/` and fails on `SharePoint`, `PnP`, `OData`,
`RoleTypeKind`, `BasePermissions`, `RoleDefinitionBindings`, and `web` as a word. Comments
count: that is where the assumptions first showed.

## Testing

- `FakeIdentityProvider` implements the new contract with neutral names and no
  `callerRoleOnBreak` by default; a test can set one to exercise the cleanup.
- The fake sends one chunk by default and has a settable chunk size, so identity's tests can abort
  between chunks. `@speel/pnpjs` tests cover 101 operations in two ordered requests, an abort
  between them, and a failed first request that leaves the second unsent.
- Identity tests cover each result order above, including a lost request with an aborted signal,
  and `applySecurables` reporting a lost request without blaming permissions.
- Type and runtime tests cover an explicit `undefined` resource, in the services and the hooks.
- `seedSecurable` and `seedResourceSecurable` keep their names and arguments.
- `@speel/pnpjs` tests pin: every permission name against PnP's enum; the four neutral
  aliases; Limited Access present in `roles`; a refused grant reported as a failure; the `$select`/`$expand` sent for `RoleAssignments` is the
  one sent today; the record is reshaped on single, paged, by-ids and batched reads.
- `@speel/react`: the hooks accept an entity type and an entity without refetching each render,
  and two `row()` descriptors over different types stay distinct (a type is a function, which
  `JSON.stringify` drops).
- A type test proves SharePoint's names are absent with identity alone and present once
  `@speel/pnpjs` is imported.

## Compatibility

Breaking. The changeset carries this table:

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

An app upgrades every `@speel/*` package together, as the lockstep group already requires. No
list, column or migration changes.

## Left to the builder

File layout inside each package; how a descriptor is told apart from an entity that has its own
`kind` property; the exact `Kind` strings for SharePoint's less common role types; the order of
the commits, provided each one builds and passes.
