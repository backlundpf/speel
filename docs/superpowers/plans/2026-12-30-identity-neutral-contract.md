# Identity neutral contract Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove SharePoint's vocabulary, wire shapes and rules from `@speel/identity`; `@speel/pnpjs` supplies them.

**Architecture:** Identity keeps the queue, policies, diff engine and services, over neutral types. `@speel/pnpjs` adds SharePoint's names by module augmentation, converts wire records before they cross the seam, and sizes its own requests. Each task changes both sides of one seam, so every commit builds and passes.

**Tech Stack:** TypeScript (NodeNext, `exactOptionalPropertyTypes`), PnPjs v4, vitest, changesets.

**Spec:** `docs/superpowers/specs/2026-12-30-identity-neutral-contract-design.md`

## Global Constraints

- Branch `refactor/identity-neutral-contract`. `ID/` below means `packages/speel-identity/`, `PNP/` means `packages/speel-pnpjs/`, `CORE/` means `packages/speel-core/`, `REACT/` means `packages/speel-react/`.
- `@speel/identity` depends on `@speel/core` only. Every `@speel/identity` import in `PNP/src` is type-only.
- Relative imports carry `.js`.
- No consumer app, organization or tenant is named in any file or commit message.
- No deprecated aliases. Core's `SiteUser`, `SiteGroup`, `PrincipalType` and `ctx.siteUsers` keep their names. Core's own `maxBatchSize` is untouched.
- `RoleAssignments`, `HasUniqueRoleAssignments`, `ISecurable`, `securable()`, `DesiredPermissions`, `groups.associated()`, `seedSecurable` and `seedResourceSecurable` keep their names.
- Platform-managed roles ("Limited Access") are transparent: reads include them, saves send them, and nothing in identity refuses them.
- Packages resolve each other through `dist`, so rebuild a changed package before testing the packages above it: `npm run build -w @speel/core`, then `identity`, then `pnpjs` and `react`. After the builds, run the package suites at the same time, in separate parallel commands (`npm test -w @speel/<name>`); they do not depend on each other. `npm test` also type-checks `test/`.
- Stage files by name, never `git add -A`. End commit messages with the attribution line the session specifies.

## Review Focus

1. A row that has not loaded: `usePermission("update", undefined)` must not answer for the root (Task 5).
2. A list read with `.expand((x) => x.RoleAssignments)` through each read path (single, paged, by ids, batched, change feed) returns the same shape (Task 2).
3. A plan for a resource where someone holds only "Limited Access": no revoke of it is planned when `ignoreRoles` names it (Task 2).
4. A request lost mid-save: nothing after it is sent, and the caller can tell unknown from unsent (Task 8).
5. A built-in role whose type number the provider does not know: still refused by `roles.update` and `roles.delete` (Task 1).

---

### Task 1: Role kinds

**Files:**

- Modify: `ID/src/Roles/{roleDefinitions,RoleManager,RoleDefinitionSet}.ts`, `ID/src/Permissions/reconcile.ts`, `ID/src/testing/FakeIdentityProvider.ts`, `ID/src/index.ts`
- Create: `PNP/src/identity/augmentation.ts`, `PNP/src/identity/roleKind.ts`; import `./identity/augmentation.js` from `PNP/src/index.ts`
- Modify: `PNP/src/identity/SharePointIdentityProvider.ts`
- Test: `ID/test/platform.ts` (create), `ID/test/{RoleManager,RoleManager.writes,RoleDefinitionSet,FakeIdentityProvider.roles}.test.ts`, `PNP/test/roleKind.test.ts` (create), `PNP/test/SharePointIdentityProvider.roles.test.ts`; other tests that seed `RoleTypeKind`

**Interfaces:**

- Produces, in identity: `interface RoleKindNames {}`, `type RoleKind = keyof RoleKindNames`, `RoleDefinition.Kind?: RoleKind` (replaces `RoleTypeKind`), `RoleManager.getByKind(kind: RoleKind): Promise<RoleDefinition | null>`, `RoleDefinitionSet.getByKindAsync(kind: RoleKind)`. Both `getByType` forms are removed.
- Produces, in pnpjs: `roleKind(typeKind: unknown): RoleKind | undefined`, and `toRoleRecord(rec)`, which copies a wire role with `Kind` in place of `RoleTypeKind`. Every role record the provider returns goes through it.
- `ID/test/platform.ts` augments the interface for identity's own tests (`administrator`, `reader`, `contributor`, `guest`) and is imported by `ID/test/harness.ts`. Later tasks add to it.

SharePoint's kinds: 1 `guest`, 2 `reader`, 3 `contributor`, 4 `webDesigner`, 5 `administrator`, 6 `editor`, 7 `reviewer`, 8 `restrictedReader`, 9 `restrictedGuest`, 255 `system`. 0 and absent give `undefined`; any other number gives `other`. All of these names go in the augmentation.

- [ ] **Step 1: Write the failing tests**

```ts
// PNP/test/roleKind.test.ts
it.each([
  [1, "guest"],
  [2, "reader"],
  [3, "contributor"],
  [4, "webDesigner"],
  [5, "administrator"],
  [6, "editor"],
  [7, "reviewer"],
  [8, "restrictedReader"],
  [9, "restrictedGuest"],
  [255, "system"],
  [42, "other"],
])("%i is %s", (n, kind) => {
  expect(roleKind(n)).toBe(kind);
});
it.each([0, undefined])("%s is a custom role", (n) => {
  expect(roleKind(n)).toBeUndefined();
});

// ID/test/RoleManager.test.ts
it("finds a role by kind, whatever its name", async () => {
  h.ids.seedRoleDefinition({
    Id: 9,
    Name: "Contrôle total",
    Kind: "administrator",
  });
  expect((await h.identity.roles.getByKind("administrator"))?.Id).toBe(9);
});
```

In `RoleManager.writes.test.ts`, the existing built-in refusal tests seed `Kind` instead of `RoleTypeKind`.

- [ ] **Step 2: Run them and see them fail** (`getByKind` and `roleKind` do not exist).
- [ ] **Step 3: Implement.** `RoleManager`'s built-in check becomes `definition.Kind !== undefined`. `reconcile.ts` calls `getByKind`; keep its behavior otherwise (Task 7 moves the rule). Because identity alone has no kinds, write that one call as `getByKind("administrator" as RoleKind)` until Task 7.
- [ ] **Step 4: Build, then run the identity and pnpjs suites.** Expected: PASS.
- [ ] **Step 5: Commit** `refactor(identity)!: name built-in roles by kind, not type number`

### Task 2: One role-assignment shape, converted by the provider

**Files:**

- Modify: `CORE/src/Query/{IncludeNode,QueryExecutor,SpecialExpand}.ts`, `CORE/src/providers/ISharePointProvider.ts`, `CORE/src/testing/FakeStorageProvider.ts`
- Modify: `ID/src/Permissions/{permissionTypes,securableExpand,PermissionManager,reconcile}.ts`, `ID/src/providers/IIdentityProvider.ts`, `ID/src/testing/{FakeIdentityProvider,seedSecurable}.ts`, `ID/src/index.ts`
- Create: `PNP/src/identity/securable.ts`; modify `PNP/src/{SharePointProvider,readValues,index}.ts`, `PNP/src/identity/SharePointIdentityProvider.ts`
- Test: `CORE/test/unit/Query/SpecialExpand.test.ts`, `ID/test/{securableExpand,securableRead,entitySecurable,reconcile}.test.ts`, `PNP/test/securable.test.ts` (create), `PNP/test/SharePointProvider.nestedExpand.test.ts`, `PNP/test/SharePointIdentityProvider.{permissions,freshReads}.test.ts`

**Interfaces:**

- Core: `IExpandSpec.source?: ISourceHandle`, copied onto `IExpandClause.source` for special expands. `expandPaths` and `selectPaths` are removed from both, and from the fake.
- Identity:

```ts
export interface RoleAssignment { member: Principal; roles: string[] }
export interface ISecurable {
  readonly RoleAssignments?: RoleAssignment[];
  readonly HasUniqueRoleAssignments?: boolean;
}
export interface DiffOptions {
  /** Roles the platform assigns itself: never compared, never revoked. */
  readonly ignoreRoles: readonly string[];
}
diffSecurable(actual: ISecurable, desired: DesiredPermissions, options: DiffOptions): SecurableReport
planOperations(actual: ISecurable, desired: DesiredPermissions, options: DiffOptions): PlannedOperation[]
IIdentityProvider.getSecurableAsync(resource: ResolvedResource): Promise<ISecurable>
```

- Removed from identity: `SPRoleAssignment`, `asRoleAssignments`, `materializeSPRoleAssignments`, `SYSTEM_ROLES`, `EffectiveBasePermissions`, `getRoleAssignmentsAsync`. `assignments()` returns `securable()`'s `RoleAssignments`.
- The expand: `navName: "RoleAssignments"`, `source: { kind: "provider", key: "roleAssignments" }`. The storage provider puts one `ISecurable`-shaped object in the record under `RoleAssignments`; identity's `materialize` spreads it onto the entity, passing each `member` through `toPrincipal`. A record without it materializes as `RoleAssignments: []`, `HasUniqueRoleAssignments: false`.
- Pnpjs exports `toSecurable(record: Record<string, unknown>): ISecurable` (reads `RoleAssignments`, bare or `{ results }`, and `HasUniqueRoleAssignments`; builds core `Principal` instances) and `SYSTEM_ROLES: readonly string[]` with today's three names.

- [ ] **Step 1: Write the failing tests**

```ts
// PNP/test/securable.test.ts
it("converts SharePoint's payload, bare or wrapped, and keeps Limited Access", () => {
  const rows = [
    {
      Member: { Id: 3, Title: "Auditors", PrincipalType: 8 },
      RoleDefinitionBindings: {
        results: [
          { Id: 1, Name: "Read" },
          { Id: 2, Name: "Limited Access" },
        ],
      },
    },
  ];
  const expected = {
    HasUniqueRoleAssignments: true,
    RoleAssignments: [
      {
        member: expect.objectContaining({
          Id: 3,
          Title: "Auditors",
          PrincipalType: 8,
        }),
        roles: ["Read", "Limited Access"],
      },
    ],
  };
  expect(
    toSecurable({ HasUniqueRoleAssignments: true, RoleAssignments: rows }),
  ).toEqual(expected);
  expect(
    toSecurable({
      HasUniqueRoleAssignments: true,
      RoleAssignments: { results: rows },
    }),
  ).toEqual(expected);
});

// ID/test/reconcile.test.ts
it("neither reports nor revokes an ignored role", () => {
  const actual = {
    HasUniqueRoleAssignments: true,
    RoleAssignments: [{ member: visitor, roles: ["Limited Access"] }],
  };
  const desired = { inherits: false, assignments: [] };
  const options = { ignoreRoles: ["Limited Access"] };
  expect(diffSecurable(actual, desired, options).status).toBe("matches");
  expect(planOperations(actual, desired, options)).toEqual([]);
  expect(planOperations(actual, desired, { ignoreRoles: [] })).toEqual([
    { kind: "revoke", principal: visitor, role: "Limited Access" },
  ]);
});
```

In `SharePointProvider.nestedExpand.test.ts`, send the clause `{ navColumn: "RoleAssignments", selectFields: [], source: { kind: "provider", key: "roleAssignments" } }` and assert:

- `$expand` is exactly `RoleAssignments`, `RoleAssignments/Member`, `RoleAssignments/RoleDefinitionBindings`, and `$select` ends with `RoleAssignments/Member`, `RoleAssignments/RoleDefinitionBindings`, `HasUniqueRoleAssignments`: what is sent today;
- a raw row comes back with `RoleAssignments` holding `{ RoleAssignments: [{ member, roles }], HasUniqueRoleAssignments }`, with no top-level `HasUniqueRoleAssignments`, from `getItemByIdAsync`, `getItemsByIdsAsync`, `getItemsPagedAsync`, `executeReadBatchAsync` (both kinds) and the change feed;
- an expand sourced from provider key `nope` throws an error naming `nope`;
- a person-column expand still behaves as its existing tests say.

- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement core and pnpjs.** `selectAndExpand` and `readValues.typeRecord` test for the `roleAssignments` key before their person-column branch, then call `principalSourceKey` so an unserved key throws. All read paths already pass `expand` to `coerceRecord(s)`, so converting in `typeRecord` covers them.
- [ ] **Step 4: Implement identity.** `seedSecurable` keeps its signature and seeds one `ISecurable` payload with `seedExpandPayload`; `SecurableSeedTarget` drops `seedItemFields`. The fake identity provider stores and returns the neutral shape. Delete the tests of the removed helpers; keep every reconcile test, adding `{ ignoreRoles: … }`.
- [ ] **Step 5: Build, then run the core, identity, pnpjs and react suites in parallel.** Expected: PASS.
- [ ] **Step 6: Commit** `refactor(identity)!: read role assignments in one shape`

### Task 3: Permission names and sets

**Files:**

- Modify: `ID/src/Permissions/{PermissionKind,permissionTypes}.ts`, `ID/src/Authorization/AuthorizationService.ts`, `ID/src/providers/IIdentityProvider.ts`, `ID/src/SpeelIdentity.ts`, `ID/src/testing/FakeIdentityProvider.ts`, `ID/src/index.ts`
- Modify: `PNP/src/identity/{augmentation,kindMap,permissionMask,SharePointIdentityProvider}.ts`
- Test: `ID/test/{permissionKind.test-d,AuthorizationService.test,policies.test,FakeIdentityProvider.permissions.test}.ts`, `PNP/test/{permissionMask,SharePointIdentityProvider.permissions}.test.ts`, `PNP/test/vocabulary.test-d.ts` (create)

**Interfaces:**

- Identity: `interface PermissionNames { read: true; create: true; update: true; delete: true; managePermissions: true }`, `type PermissionKind = keyof PermissionNames`, `IIdentityProvider.getEffectivePermissionsAsync(resource, loginName?): Promise<ReadonlySet<PermissionKind>>`, `authorization.effectivePermissions()` returning the same. `BasePermissions` and `IIdentityProvider.hasPermission` are removed.
- Pnpjs: augments `PermissionNames` with the 34 existing names other than `managePermissions`. `KIND` maps all 39 names, with `read` → `ViewListItems`, `create` → `AddListItems`, `update` → `EditListItems`, `delete` → `DeleteListItems`. `kindsIn(mask: BasePermissions): ReadonlySet<PermissionKind>` lives in `permissionMask.ts`, where `BasePermissions` now lives unexported, and tests each kind with PnP's `hasPermissions`.

- [ ] **Step 1: Write the failing tests**

```ts
// PNP/test/permissionMask.test.ts
it("decodes a mask into SharePoint's names and the neutral ones", () => {
  const kinds = kindsIn(
    maskFor(["viewListItems", "editListItems", "enumeratePermissions"]),
  );
  expect([...kinds].sort()).toEqual([
    "editListItems",
    "enumeratePermissions",
    "read",
    "update",
    "viewListItems",
  ]);
});
it("round-trips every name", () => {
  for (const kind of Object.keys(KIND) as PermissionKind[])
    expect(kindsIn(maskFor([kind])).has(kind)).toBe(true);
});

// ID/test/permissionKind.test-d.ts: identity alone
const ok: PermissionKind = "update";
// @ts-expect-error SharePoint's names come from its provider package
const no: PermissionKind = "viewListItems";

// PNP/test/vocabulary.test-d.ts: with pnpjs in the compilation
const sp: PermissionKind = "viewListItems";
// @ts-expect-error a typo is still an error
const typo: PermissionKind = "viewListItem";
```

- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.** `AuthorizationService` caches the set promises under the same keys and rules as the masks. The settings store's `canWrite` asks for `"create"`. Identity's and react's tests use the neutral names.
- [ ] **Step 4: Build, then run the identity, pnpjs and react suites in parallel.** Expected: PASS.
- [ ] **Step 5: Commit** `refactor(identity)!: neutral permission names, extended by the provider`

### Task 4: Neutral resources

**Files:**

- Modify: `ID/src/Permissions/{resources,ResourceResolver,PermissionManager,reconcile}.ts`, `ID/src/Authorization/{AuthorizationService,PolicyBuilder}.ts`, `ID/src/SpeelIdentity.ts`, `ID/src/index.ts`
- Create: `PNP/src/identity/resources.ts`; modify `PNP/src/identity/SharePointIdentityProvider.ts`, `PNP/src/index.ts`
- Test: `ID/test/{resources,resourceResolution,AuthorizationService,policies,PermissionManager}.test.ts`, `ID/test/resources.test-d.ts` (create), `PNP/test/SharePointIdentityProvider.{permissions,batch}.test.ts`; other tests that build resources

**Interfaces:**

- Identity: `ResourceRef`, `ResolvedResource`, `root()` and `row(type, id)` exactly as in the spec. `resourceKey` gives `root`, `sourceKey(source)`, or `${sourceKey(source)}:${id}`. `web`, `list`, `itemIn`, `item`, `onWeb` and `onList` are removed.
- Identity: the trailing arguments become tuples, so omitting differs from passing `undefined`:

```ts
hasPermission(kind: PermissionKind, ...on: [] | [resource: ResourceRef, user?: UserRef]): Promise<boolean>
effectivePermissions(...on: [] | [resource: ResourceRef, user?: UserRef]): Promise<ReadonlySet<PermissionKind>>
authorize(name: string, ...on: [] | [resource: ResourceRef, user?: UserRef]): Promise<boolean>
```

- Pnpjs: `web(): ResourceRef`, `list(title: string): ResourceRef`, `itemIn(title: string, id: number): ResourceRef`. The provider addresses a source with `getByTitle` or `getById`, by the handle's `kind`.
- A descriptor is a plain object (its prototype is `Object.prototype`) whose `kind` is `root`, `source` or `row`. Anything else that is not a function is an entity, even one with its own `kind` property.

- [ ] **Step 1: Write the failing tests**

```ts
// ID/test/resourceResolution.test.ts (Contract is mapped to the list titled "Contracts")
const contracts = {
  kind: "source",
  source: { kind: "title", value: "Contracts" },
};
expect(resolver.resolve(Contract)).toEqual(contracts);
expect(resolver.resolve(contract7)).toEqual({
  ...contracts,
  kind: "row",
  id: 7,
});
expect(resolver.resolve(row(Contract, 7))).toEqual({
  ...contracts,
  kind: "row",
  id: 7,
});
// also: a type bound by list id resolves to { kind: "id", value }; an entity whose own
// `kind` is "root" resolves to its row; an unsaved entity and an unmapped type still throw

// ID/test/AuthorizationService.test.ts
it("refuses an explicit undefined resource instead of answering for the root", async () => {
  await expect(
    auth.hasPermission("update", undefined as never),
  ).rejects.toThrow(InvalidOperationException);
  await expect(auth.effectivePermissions(undefined as never)).rejects.toThrow(
    InvalidOperationException,
  );
  await expect(auth.authorize("Publish", undefined as never)).rejects.toThrow(
    InvalidOperationException,
  );
  expect(ids.reads).toEqual([]);
});

// ID/test/resources.test-d.ts
declare const maybe: Contract | undefined;
// @ts-expect-error a row that may not have loaded is not a resource
void auth.hasPermission("update", maybe);
void auth.hasPermission("update", Contract);
void auth.hasPermission("read");
```

- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.** The error message says to omit the argument or pass `root()`. `canWrite` asks `hasPermission("create", UserSetting)`. Pnpjs's own tests use its helpers.
- [ ] **Step 4: Make react compile** with the smallest edit to `REACT/src/identity/useIdentity.ts` that keeps its tests passing (call without the argument when `resource` is `undefined`). Task 5 sets the real behavior.
- [ ] **Step 5: Build, then run the identity, pnpjs and react suites in parallel.** Expected: PASS.
- [ ] **Step 6: Commit** `refactor(identity)!: address resources by root, type and row`

### Task 5: React hooks

**Files:**

- Modify: `REACT/src/identity/useIdentity.ts`
- Test: `REACT/test/identityHooks.test.tsx`

**Interfaces:**

- `usePermission(kind: PermissionKind, ...on: [] | [resource: ResourceRef | undefined])` and `useAuthorized(policy: string, ...on: [] | [resource: ResourceRef | undefined])`. An explicit `undefined` gives `{ allowed: false, ready: false }` and asks nothing.

- [ ] **Step 1: Write the failing tests**

  1. `usePermission("update", undefined)`, with `update` granted at the root: stays `{ allowed: false, ready: false }`, and `ids.reads` is `[]`.
  2. The same hook re-rendered with the loaded entity: becomes `{ allowed: true, ready: true }` when the row grants it.
  3. `usePermission("update", row(Thing, 1))` re-rendered with a new, equal descriptor: one entry in `ids.reads`.
  4. Changing `row(Thing, 1)` to `row(Other, 1)`: asks again and shows the second answer.
  5. `usePermission("read")`: answers for the root.

- [ ] **Step 2: Run them and see 1 and 4 fail.** Run: `npm test -w @speel/react -- identityHooks`
- [ ] **Step 3: Implement.** Compare a type or an entity by reference. Compare a descriptor by `kind`, `id`, and its source: by reference for a type, by `sourceKey` for a handle.
- [ ] **Step 4: Run the react suite.** Expected: PASS.
- [ ] **Step 5: Commit** `fix(react)!: permission hooks wait for a resource that is still loading`

### Task 6: Groups

**Files:**

- Modify: `ID/src/Principals/{GroupManager,mapPrincipal}.ts`, `ID/src/providers/IIdentityProvider.ts`, `ID/src/testing/FakeIdentityProvider.ts`, `ID/src/index.ts`, `ID/test/platform.ts`
- Modify: `PNP/src/identity/{augmentation,SharePointIdentityProvider}.ts`
- Test: `ID/test/{GroupManager,mapPrincipal}.test.ts`, `PNP/test/SharePointIdentityProvider.test.ts`

**Interfaces:**

- Identity: `interface AssociatedGroupNames {}`; `type AssociatedGroups = { [K in keyof AssociatedGroupNames]: SiteGroup | null }`; `AssociatedGroupRecords` is the same mapping to optional, nullable records. `associated()` maps whatever keys the provider returns, with `null` for a null record.
- Pnpjs augments it with `owners`, `members` and `visitors`, always returns all three keys, and puts `PrincipalType: 8` on every group record it returns (`getUserGroupsAsync`, `createGroupAsync`, `getAssociatedGroupsAsync`).
- `toSiteGroup` no longer sets `PrincipalType`; `mapPrincipal` no longer reads `ID`.

- [ ] **Step 1: Write the failing tests**

  - Replace "groupsFor reads siteGroups in chunks a query string can hold" with "groupsFor reads its groups by id in one call": 120 groups, one `getItemsByIdsAsync` call with 120 ids, no `getItemsPagedAsync` call, every `OwnerId` is 7.
  - `toSiteGroup({ Id: 3 }).PrincipalType` is `undefined`, and `toSiteGroup({ Id: 3, PrincipalType: 8 }).PrincipalType` is `8`.
  - Pnpjs: records from all three group methods carry `PrincipalType: 8`.

- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.** `fromSiteGroups` calls `db.provider.getItemsByIdsAsync` with the `SiteGroup` entity type's `sourceHandle`, `columnNames` and `properties`; a `null` result keeps the provider's record, as the existing "Just Deleted" test expects.
- [ ] **Step 4: Build, then run the identity and pnpjs suites in parallel.** Expected: PASS.
- [ ] **Step 5: Commit** `refactor(identity)!: let the provider name groups and size group reads`

### Task 7: What a break leaves behind

**Files:**

- Modify: `ID/src/providers/IIdentityProvider.ts`, `ID/src/Permissions/{PermissionManager,reconcile}.ts`, `ID/src/Save/IdentityChangeQueue.ts`, `ID/src/SpeelIdentity.ts`, `ID/src/testing/FakeIdentityProvider.ts`
- Modify: `PNP/src/identity/SharePointIdentityProvider.ts`
- Test: `ID/test/{reconcile,PermissionManager}.test.ts`, `PNP/test/SharePointIdentityProvider.{permissions,batch}.test.ts`

**Interfaces:**

- `IIdentityProvider.callerRoleOnBreak?: RoleKind`, exposed to the engine as an `@internal` getter of the same name on `PermissionManager`. The SharePoint provider sets `"administrator"`. On the fake it is a settable property, unset by default.
- `clearSubscopes` becomes `resetDescendants` in `BreakInheritanceOptions`, `IdentityOperation` and `IdentityBatchOperation`. Pnpjs passes it as `breakRoleInheritance`'s second argument.

- [ ] **Step 1: Write the failing test** in `reconcile.test.ts`: with `callerRoleOnBreak` unset, applying a plan that breaks inheritance makes one save (`ids.batches` has length 1) and never reads the current user. The existing "after a no-copy break" tests set `ids.callerRoleOnBreak = "administrator"` and otherwise stay as they are.
- [ ] **Step 2: Run it and see it fail.**
- [ ] **Step 3: Implement.** Remove the cast left by Task 1. Before writing the `resetDescendants` comment, confirm in Microsoft's `BreakRoleInheritance` reference that `clearSubscopes` makes descendants inherit again; if it says otherwise, stop and report.
- [ ] **Step 4: Build, then run the identity and pnpjs suites in parallel.** Expected: PASS.
- [ ] **Step 5: Commit** `refactor(identity)!: let the provider state what a break leaves behind`

### Task 8: Provider-side batching

**Files:**

- Modify: `ID/src/providers/IIdentityProvider.ts`, `ID/src/{SpeelIdentity,errors}.ts`, `ID/src/Permissions/reconcile.ts`, `ID/src/testing/FakeIdentityProvider.ts`
- Modify: `PNP/src/identity/SharePointIdentityProvider.ts` (use `BATCH_REQUEST_LIMIT` from `../batchLimits.js`)
- Test: `ID/test/{saveBatching,reconcile}.test.ts`, `PNP/test/SharePointIdentityProvider.batch.test.ts`

**Interfaces:**

```ts
executeBatchAsync(ops: readonly IdentityBatchOperation[], options?: { readonly signal?: AbortSignal }): Promise<readonly IdentityBatchResult[]>
// IdentityBatchResult adds
| { readonly kind: "unknown"; readonly clientToken: string; readonly body?: string }
| { readonly kind: "notSent"; readonly clientToken: string }
// IdentityOperationFailure adds
readonly outcome: "failed" | "unknown" | "notSent";
// ApplyResult's failed member adds
failures: readonly IdentityOperationFailure[];
```

- `IIdentitySaveOptions.maxBatchSize` is removed. An operation whose reference did not resolve has outcome `failed`; a missing result counts as `unknown`.
- The fake has `chunkSize = Infinity`, records each chunk's size in `batches`, checks the signal before each chunk, and treats `failNext("executeBatch")` as a lost chunk: its operations are `unknown`, later ones `notSent`.

- [ ] **Step 1: Write the failing pnpjs tests**

  - 101 operations: two `$execute` calls, the first 100 operations enrolled before the first and the last one after it.
  - The signal aborted during the first `$execute`: operation 101 is `notSent` and never enrolled.
  - The first `$execute` rejects with `new Error("offline")` and its request promises never settle: the call resolves, 100 results are `unknown` with body `offline`, and operation 101 is `notSent` and never enrolled.
  - One refused request ("You cannot grant…", status 400) is a `failure` with that message, and its neighbors succeed.

- [ ] **Step 2: Write the failing identity tests**

  - All operations go to the provider in one call.
  - Aborted between chunks (`chunkSize = 1`): throws `SaveAbortedException`, and only what did not land is pending. This is the existing test, moved from `maxBatchSize` to `chunkSize`.
  - Lost second chunk of three (`chunkSize = 1`): throws `IdentitySaveException` with `applied` 1, outcomes `["unknown", "notSent"]`, and nothing pending.
  - The same with the signal also aborted: still `IdentitySaveException`, nothing pending.
  - `applySecurables` with a lost chunk: `ok` is `false`, `failures[0].outcome` is `"unknown"`, and `message` does not contain `permission`. With a refused operation, `message` still contains `You may not have permission`.

- [ ] **Step 3: Run both and see them fail.**
- [ ] **Step 4: Implement**, taking results in the spec's order: any `unknown`, then any `notSent`, then any `failure`. The pnpjs loop follows `SharePointFileSystem.batchedRequests`, except that it stops after a lost chunk. Messages: `unknown` reads `The request failed, so this may or may not have been applied: <body>`; `notSent` reads `Not sent, because an earlier request failed.`
- [ ] **Step 5: Build, then run the identity and pnpjs suites in parallel.** Expected: PASS.
- [ ] **Step 6: Commit** `refactor(identity)!: let the provider size its batches, and report lost requests`

### Task 9: Word guard, docs and changeset

**Files:**

- Create: `ID/test/neutral.test.ts`, `.changeset/identity-neutral-contract.md`
- Modify: comments and messages in `ID/src/**`; `ID/package.json` (`description`, `keywords`); `ID/README.md`; `ID/docs/{identity,permissions}.md`; `PNP/docs/{provider,principals}.md`, `PNP/README.md`; `CORE/docs/{permissions,providers}.md`; `REACT/docs/user-settings.md` and other react pages that show the hooks

- [ ] **Step 1: Write the failing test.** Read every file under `ID/src` and fail, listing `file:line`, on any match of `/SharePoint|PnP|OData|RoleTypeKind|BasePermissions|RoleDefinitionBindings|\bweb\b/i`.
- [ ] **Step 2: Run it, then reword each hit** until it passes. Keep the reason a comment gives and state it neutrally. The "no provider configured" error says to pass a provider package's identity factory to `useProvider`.
- [ ] **Step 3: Update the docs**, keeping the four H2s and the 250-line cap. Check every example against `src/index.ts`. A new pnpjs page, `PNP/docs/identity.md`, with a README TOC line, covers: `web`, `list` and `itemIn`; the permission and role-kind names; `toSecurable`; request batching; and platform-managed roles: which ones SharePoint assigns itself, that reads include them, that SharePoint refuses to grant them and the refusal arrives in `IdentitySaveException.failures`, and why the diff needs `ignoreRoles: SYSTEM_ROLES`.
- [ ] **Step 4: Write the changeset**: `minor` for `@speel/core`, `@speel/identity`, `@speel/pnpjs` and `@speel/react`, with the spec's before/after table, and the removal of `expandPaths`/`selectPaths` for provider authors.
- [ ] **Step 5: Run the gate.** `npm run verify` and `npm run format:check`; they are independent, so run them at the same time. Expected: both pass.
- [ ] **Step 6: Commit** `docs(identity): document the neutral contract and guard it`
- [ ] **Step 7: Run `npm run check:changeset`**, which reads committed files. Expected: PASS.

A check against a live site (the expand, a refused Limited Access grant, a break with cleanup) needs the owner's go-ahead and is not part of this plan.
