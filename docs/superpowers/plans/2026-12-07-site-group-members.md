# SiteGroup Members and Owner Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Load a SharePoint group's members and owner through the include tree
(`include(o => o.UserGroup).thenInclude(g => g.Members).thenInclude(m => m.User)`), without
adding any SharePoint-shaped surface to core, and fix #128 on the way.

**Architecture:** Membership is a join entity, `SiteGroupMember(GroupId, UserId)`, read from
a new provider source `siteGroupMembers`; `SiteGroup.Members` is an ordinary inverse
collection over it and `SiteGroup.Owner` an ordinary FK reference over a provider-filled
`OwnerId`. Core's navigation kinds, read operations and include planner are untouched. The
SharePoint provider answers the new source with one `$batch` entry per group
(`sitegroups/getById(n)/users`), where a hidden group's entry 403s alone and yields no rows.

**Tech Stack:** TypeScript (Stage-3 decorators), vitest, PnPjs 4, npm workspaces, Changesets.

**Spec:** `docs/superpowers/specs/2026-12-07-site-group-members-design.md`

## Global Constraints

- Public repo: no consumer app, org, tenant or account names anywhere — code, tests,
  docs, commit messages. Example entities use generic names (`teams`, `AccessGroup`).
- Module specifiers: relative imports carry `.js`; package tsconfigs are NodeNext.
- No new navigation kind, no change to `IReadOperation`, `IStorageProvider`'s method set,
  or `IncludeResolver`. If a task seems to need one, stop and report.
- Provider sources stay read-only through the entity API (`DbSet.add/remove` throw).
- Synthesized membership `Id` = `GroupId * 2 ** 26 + UserId`; throw if either id is
  `>= 2 ** 26`.
- Hidden membership: no rows for that group, never an error and never other groups
  affected. `CanCurrentUserViewMembership === false` on the group is how callers tell
  hidden from empty.
- Live SharePoint facts (verified 2026-12-07): a hidden group's `getById(n)/users` batch
  entry answers `403`, code `-2147024891, System.UnauthorizedAccessException`, while the
  batch is 200 and other entries succeed; `siteGroups?$expand=Owner&$select=Owner/Id`
  works; a group owner is readable by id from the UIL.
- Changeset: `minor` for `@speel/core`, `@speel/pnpjs`, `@speel/identity`.
- Never start the sample's serve (`npm run dev`) or a Playwright webServer without asking
  the user first.
- After editing `packages/speel-core/src`, rebuild core (`npm run build -w @speel/core`)
  before running downstream packages' tests — they resolve `@speel/core` through `dist`.

## Review Focus

1. **The same user in two groups in one include** — two distinct `SiteGroupMember` rows,
   one shared tracked `SiteUser` instance. Test: Task 2, step 1 (`shares one SiteUser…`).
2. **A hidden group next to visible ones in one include** — visible groups load, the hidden
   one gets `Members: []` and its flag reads `false`; nothing throws. Test: Task 2 step 1
   and Task 4 step 1 (`a 403 entry yields no rows…`).
3. **More than `BATCH_REQUEST_LIMIT` (100) groups in one membership read** — chunked into
   several `$batch` calls, every group answered. Test: Task 4 step 1 (`chunks 101 groups…`).
4. **The user's real chain from a list row** — a list entity with a `@ManyToOne` to
   `SiteGroup`, `include → thenInclude(Members) → thenInclude(User)`. Test: Task 2 step 1
   (`loads members from a list row's group column`).
5. **A principal id at or past 2^26** — throws naming the id rather than colliding. Test:
   Task 2 step 1 (fake) and Task 4 step 1 (pnpjs).

---

### Task 1: Core shapes — `SiteGroupMember`, `SiteGroup.Members` / `Owner` / flag

**Files:**

- Create: `packages/speel-core/src/SiteGroupMember.ts`
- Modify: `packages/speel-core/src/SiteGroup.ts`
- Modify: `packages/speel-core/src/index.ts:175` (export next to `SiteGroup`)
- Test: `packages/speel-core/test/unit/ModelBuilder/siteGroupMember.test.ts` (create)

**Interfaces:**

- Produces:

  ```ts
  @Entity({ source: { kind: "provider", key: "siteGroupMembers" } })
  export class SiteGroupMember {
    @Key public Id?: number;
    @ManyToOne(() => SiteGroup, { foreignKey: "GroupId", inverse: (g) => g.Members, systemGenerated: true })
    readonly Group?: SiteGroup;   readonly GroupId?: number;
    @ManyToOne(() => SiteUser, { foreignKey: "UserId", systemGenerated: true })
    readonly User?: SiteUser;     readonly UserId?: number;
  }
  // SiteGroup gains:
  @BooleanField() CanCurrentUserViewMembership?: boolean;
  @OneToMany(() => SiteGroupMember, { inverse: (m) => m.Group }) readonly Members?: SiteGroupMember[];
  @ManyToOne(() => Principal, { foreignKey: "OwnerId", systemGenerated: true }) readonly Owner?: Principal;
  readonly OwnerId?: number;
  ```

  Every field initialized `= undefined`, as the existing shapes do. Targets are thunks
  (the two modules import each other).

- [ ] **Step 1: Write the failing test** — `siteGroupMember.test.ts`, building a
      `ModelBuilder` with `mb.entity(SiteGroup)` only (targets pulled by reference):
  - `it("pulls SiteGroupMember and Principal in by reference from SiteGroup")` —
    `model.findEntityType(SiteGroupMember)` and `findEntityType(Principal)` defined.
  - `it("Members is an inverse collection paired with SiteGroupMember.Group")` —
    `nav.kind === "collection"`, `nav.storage === "inverse-fk"`,
    `nav.foreignKey.columnName === "GroupId"`, `nav.inverse?.name === "Group"`.
  - `it("User and Owner are self-FK references on UserId / OwnerId")` —
    `storage === "self-fk-scalar"`, FK property names `"UserId"`, `"OwnerId"`; Owner's
    target ctor is `Principal`.
  - `it("SiteGroupMember reads the siteGroupMembers provider source")` —
    `entityType.source` deep-equals `{ kind: "provider", key: "siteGroupMembers" }`.
  - `it("columnNames carry the FKs and the flag")` — SiteGroup's `columnNames` include
    `"OwnerId"` and `"CanCurrentUserViewMembership"`; SiteGroupMember's include `"GroupId"`,
    `"UserId"`.

- [ ] **Step 2: Run to verify it fails**
      Run: `npx vitest run test/unit/ModelBuilder/siteGroupMember.test.ts` (in `packages/speel-core`)
      Expected: FAIL — cannot resolve `../../../src/SiteGroupMember.js`.

- [ ] **Step 3: Implement** `SiteGroupMember.ts` and the `SiteGroup` additions per
      Interfaces, with doc comments in the existing shapes' voice (what the row is; `Id` is
      synthesized and opaque; hidden membership reads as no rows, the flag says why). Export
      `SiteGroupMember` from `src/index.ts`.

- [ ] **Step 4: Run the core suite and downstream typecheck**
      Run: `npm test -w @speel/core && npm run build -w @speel/core && npm run typecheck && npm test -w @speel/migrations-cli -w @speel/migrations`
      Expected: all PASS. (Existing provider-source tests must still pass: the fake does not
      yet know `siteGroupMembers`, but nothing reads it yet.) The migrations run is the spec's
      "does the snapshot need anything for a new provider-sourced entity" check: provider
      sources are skipped there (`snapshot.ts`); if a snapshot test changes, stop and report.

- [ ] **Step 5: Commit** — `feat(core): SiteGroupMember join shape; SiteGroup Members, Owner, CanCurrentUserViewMembership (#129)`

---

### Task 2: `FakeStorageProvider` serves `siteGroupMembers`, `OwnerId`, the flag — and the include chain works end to end

**Files:**

- Modify: `packages/speel-core/src/testing/FakeStorageProvider.ts`
- Test: `packages/speel-core/test/unit/fakes/FakeStorageProvider.siteGroupMembers.test.ts` (create)
- Test: `packages/speel-core/test/unit/Query/siteGroupMembers.include.test.ts` (create)

**Interfaces:**

- Consumes: Task 1 shapes.
- Produces (public on the fake):
  - `seedGroupMember(groupId: number, userId: number): void` — registers a membership.
    Hidden-ness and owner are seeded on the group itself: `seedPrincipal({ …, PrincipalType: 8, OwnerId: 3, CanCurrentUserViewMembership: false })`.
  - Source `siteGroupMembers` on `getItemsPagedAsync`, `countAsync`, and batch `items` ops.
    Rows `{ Id: GroupId * 2**26 + UserId, GroupId, UserId }`, ordered by GroupId then UserId,
    one page (nextCursor null). A group seeded with `CanCurrentUserViewMembership: false`
    yields no rows. A requested id that is not a seeded group yields no rows.
  - Filter accepted: `GroupId eq n`, `GroupId in [...]`, or an `or` of `GroupId eq`s.
    Anything else — no filter, another column, `not`, `ne` — throws
    `QueryTranslationException` with message containing `"siteGroupMembers"` and `"GroupId"`.
    `orderBy` of any kind throws. `getItemsByIdsAsync` on this source throws (same wording).
  - `OwnerId`, `CanCurrentUserViewMembership` are uncarried on `principals` / `siteUsers`;
    on `siteGroups` they project from the seed; a filter or orderBy on `OwnerId` throws.

- [ ] **Step 1: Write the failing tests**

  `FakeStorageProvider.siteGroupMembers.test.ts` (provider-level):
  - `"GroupId eq answers that group's members with GroupId and UserId"` — seed group 12
    with users 6 and 9 → rows `[{Id: 12*2**26+6, GroupId:12, UserId:6}, {…9}]`.
  - `"GroupId in answers per group; a non-group id yields nothing"` — `in [12, 999]`.
  - `"a group whose membership is hidden yields no rows, others unaffected"`.
  - `"refuses no filter, a UserId filter, and orderBy — naming siteGroupMembers and GroupId"`.
  - `"by-ids on siteGroupMembers throws"`.
  - `"siteGroups projects OwnerId and CanCurrentUserViewMembership; principals and siteUsers omit them"`.
  - `"siteGroups refuses a filter on OwnerId"`.
  - `"an id at 2**26 throws naming the id"` — seed user `2 ** 26`, member of group 12, read throws `/67108864/`.

  `siteGroupMembers.include.test.ts` (through a context; declare a test context with
  `siteGroups`, `siteGroupMembers`, `siteUsers` sets and a list entity
  `@Entity({ list: "Teams" }) class Team extends SpeelEntity { @ManyToOne(() => SiteGroup, { foreignKey: "AccessGroupId" }) AccessGroup; AccessGroupId }`):
  - `"include(Members).thenInclude(User) loads each group's users"`.
  - `"a group with no members gets [] and is marked loaded"` — `ctx.entry(g).collection((g) => g.Members).isLoaded === true`.
  - `"a hidden group gets [] beside loaded visible groups, and its flag reads false"`.
  - `"shares one SiteUser instance across two groups' membership rows"` — user 6 in groups
    12 and 13: `g12.Members[0].User === g13.Members[0].User`, and the two
    `SiteGroupMember` rows are distinct objects.
  - `"loads members from a list row's group column"` — seed a Team row with
    `AccessGroupId: 12`; `ctx.teams.include((t) => t.AccessGroup).thenInclude((g) => g.Members).thenInclude((m) => m.User)`
    → `team.AccessGroup.Members.map((m) => m.User.Title)` equals the seeded titles.
  - `"explicit loading: entry(g).collection(Members).loadAsync()"` loads the same rows.
  - `"include(Owner) resolves a group owner through principals, PrincipalType 8"`.
  - `"siteGroupMembers is read-only through the entity API"` — `ctx.siteGroupMembers.add(new SiteGroupMember())` throws `InvalidOperationException`.

- [ ] **Step 2: Run to verify they fail**
      Run: `npx vitest run test/unit/fakes/FakeStorageProvider.siteGroupMembers.test.ts test/unit/Query/siteGroupMembers.include.test.ts`
      Expected: FAIL — `unknown provider source 'siteGroupMembers'`.

- [ ] **Step 3: Implement** in `FakeStorageProvider.ts`: a `groupMembers: Map<number, Set<number>>`
      registry beside `principalsById`; route `siteGroupMembers` before `principalSource()`
      (it is not a principal view) in `getItemsPagedAsync`, `getItemsByIdsAsync`,
      `countAsync`; a `groupIdsOf(filter): number[]` helper for the accepted filter shapes;
      extend `UNCARRIED_COLUMNS` (`principals`/`siteUsers` gain `OwnerId`,
      `CanCurrentUserViewMembership`) and refuse `OwnerId` in filter/orderBy on `siteGroups`
      with its own message. Update the "unknown provider source … Served:" list.

- [ ] **Step 4: Run the core suite**
      Run: `npm test -w @speel/core`
      Expected: PASS, including the existing provider-source and conformance tests.

- [ ] **Step 5: Commit** — `feat(core): FakeStorageProvider serves siteGroupMembers, OwnerId and the membership flag (#129)`

---

### Task 3: Conformance cases for `siteGroupMembers` and the group columns

**Files:**

- Modify: `packages/speel-core/src/testing/conformance/providerConformance.ts`
- Modify: `packages/speel-core/test/unit/conformance/FakeStorageProvider.conformance.test.ts`
- Modify: `samples/spfx-sample/src/webparts/adminDashboard/speel/conformance.ts`

**Interfaces:**

- Consumes: Task 2 fake API (`seedGroupMember`).
- Produces: `IProviderConformanceHarness.groupMembership(): Promise<{ groupId: number; userIds: readonly number[] }>`
  — a group with at least one member, visible to the running account, found without the
  provider under test (raw REST live; seeds in the unit run).

- [ ] **Step 1: Add the cases** (after the existing provider-source read cases, before the
      unknown-key case):
  - `"siteGroupMembers by GroupId returns the group's members, each row carrying GroupId and UserId"` —
    sorted `UserId`s equal `sortedNumbers(userIds)`; every `GroupId === groupId`; `Id`s unique.
  - `"siteGroupMembers GroupId in answers per group, and an id that is no group yields nothing"` —
    `in [groupId, NEVER_AN_ID]` equals the eq answer.
  - `"siteGroupMembers refuses any filter but GroupId"` — no filter and `eq("UserId", …)`
    both reject with a message containing `"GroupId"`.
  - `"siteGroups rows carry a numeric OwnerId and a boolean CanCurrentUserViewMembership"` —
    for `principals().group`.
  - `"executeReadBatchAsync serves items on siteGroupMembers"` — one `items` op with
    `eq("GroupId", groupId)`, same answer as the drain.

  Add the harness member to `IProviderConformanceHarness` with a doc comment in the
  existing style.

- [ ] **Step 2: Wire the fake harness** — seed group `GROUP` with `OwnerId` and
      `CanCurrentUserViewMembership: true`, `seedGroupMember(GROUP.Id, USER.Id)`;
      `groupMembership: async () => ({ groupId: GROUP.Id, userIds: [USER.Id] })`.
      Run: `npx vitest run test/unit/conformance/FakeStorageProvider.conformance.test.ts` (in `packages/speel-core`)
      Expected: PASS, including the five new cases.

- [ ] **Step 3: Wire the sample's live harness** — raw REST:
      `sitegroups?$select=Id,CanCurrentUserViewMembership`, then for the first visible group
      `sitegroups/getById(id)/users?$select=Id` until one has members; throw
      `"conformance: no visible group with members"` if none.
      Run: `npm run build -w @speel/core && npm --prefix samples/spfx-sample run build:check`
      Expected: PASS.

- [ ] **Step 4: Commit** — `test(core): conformance cases for siteGroupMembers and group owner/flag columns (#129)`

---

### Task 4: pnpjs — `siteGroupMembers` source, `OwnerId` projection, the flag

**Files:**

- Create: `packages/speel-pnpjs/src/groupMemberSource.ts`
- Modify: `packages/speel-pnpjs/src/principalSources.ts` (`OUTBOUND`, `inboundRecord`, `selectFor`, filter/orderBy refusal of `OwnerId`)
- Modify: `packages/speel-pnpjs/src/SharePointProvider.ts` (routing in `getItemsPagedAsync`, `getItemsByIdsAsync`, `countAsync`, `prepareRead`; `IPrincipalCollection` gains `expand`; `principalQuery` expands `Owner` when `OwnerId` is asked of `siteGroups`)
- Modify: `packages/speel-pnpjs/src/identity/SharePointIdentityProvider.ts` (`getUserGroupsAsync`, `getAssociatedGroupsAsync`, `createGroupAsync` records carry `OwnerId` and the flag)
- Modify: `packages/speel-pnpjs/test/fakePrincipalSp.ts` (record `expand`; `siteGroups.getById(n).users` served from a `groupUsers` map, a `hiddenGroups` set answering `{ status: 403 }`)
- Test: `packages/speel-pnpjs/test/SharePointProvider.siteGroupMembers.test.ts` (create)
- Test: `packages/speel-pnpjs/test/principalSources.test.ts`, `packages/speel-pnpjs/test/SharePointIdentityProvider.test.ts` (extend)

**Interfaces:**

- Consumes: the `siteGroupMembers` contract fixed by Tasks 2–3.
- Produces, in `groupMemberSource.ts`:
  - `export const GROUP_MEMBERS_KEY = "siteGroupMembers";`
  - `export function groupIdsOf(filter: FilterNode | undefined): number[]` — accepted shapes
    as Task 2; otherwise `QueryTranslationException` naming `siteGroupMembers` and `GroupId`.
  - `export function memberRow(groupId: number, userId: number): { Id: number; GroupId: number; UserId: number }` — packs, throws past 2^26.

- [ ] **Step 1: Write the failing tests** — `SharePointProvider.siteGroupMembers.test.ts`:
  - `"reads each group's users in one batch, select Id only"` — queries recorded as
    `siteGroups` `getById(12)` → `users`, `select ["Id"]`.
  - `"a 403 entry yields no rows for that group; the others load"`.
  - `"a 404 entry (not a group) yields no rows"`.
  - `"any other entry error fails the read"` — `{ status: 500 }` rejects.
  - `"chunks 101 groups into two batches and answers every group"`.
  - `"countAsync agrees with the drained rows"`.
  - `"executeReadBatchAsync serves an items op on siteGroupMembers under its clientToken"`.
  - `"refuses a UserId filter and by-ids reads"`.
  - `"an id at 2**26 throws naming the id"`.
  - `"siteGroups selects Owner/Id with expand Owner when OwnerId is asked, and maps it to OwnerId"`.
  - `"siteGroups maps CanCurrentUserViewMembership; principals and siteUsers drop both new columns"`.
  - `"OwnerId cannot be filtered or ordered on"`.
    In `SharePointIdentityProvider.test.ts`: `"group records from groupsFor/associated/create carry OwnerId and the flag"`.

- [ ] **Step 2: Run to verify they fail**
      Run: `npx vitest run test/SharePointProvider.siteGroupMembers.test.ts` (in `packages/speel-pnpjs`)
      Expected: FAIL — `unknown provider source 'siteGroupMembers'`.

- [ ] **Step 3: Implement.** Route `siteGroupMembers` before `principalSourceKey()` and
      extend its "This provider serves:" list. Paged/count reads: one `sp.batched()` per
      `BATCH_REQUEST_LIMIT` groups, `siteGroups.getById(n).users.select("Id")()`; settle each
      entry: rows / `[]` on status 403 or 404 / rethrow otherwise. Remember the batch fact:
      branch on `execute()`'s rejection first and never await queued promises after a failed
      `$batch`. In `prepareRead`, an `items` op on the source becomes one queued read per group
      under the op's `clientToken`, each settling the same way. Owner: when `OwnerId` is among
      `siteGroups` fields, `$select` gains `Owner/Id` and the query `$expand`s `Owner`;
      `inboundRecord` maps `rec.Owner?.Id` to `OwnerId`. Identity provider: the three raw group
      reads select `CanCurrentUserViewMembership`, `Owner/Id`, expand `Owner`, and return
      `OwnerId` in model spelling.

- [ ] **Step 4: Run the pnpjs suite**
      Run: `npm test -w @speel/pnpjs && npm run typecheck`
      Expected: PASS.

- [ ] **Step 5: Commit** — `feat(pnpjs): siteGroupMembers source from batched group users reads; OwnerId and membership flag on groups (#129, #128)`

---

### Task 5: pnpjs — principal by-ids reads as chunked `Id eq … or …` filters

**Files:**

- Modify: `packages/speel-pnpjs/src/SharePointProvider.ts` (`principalsByIdsAsync`; `preparePrincipalRead`'s `itemsByIds` branch)
- Test: `packages/speel-pnpjs/test/SharePointProvider.providerSource.test.ts` (extend)

**Interfaces:**

- Consumes: `maxInFilterValues` budget (`queryStringBudget.ts`, `inFilterBudget({ column: "Id", maxValue, selects, expands })`).
- Produces: no new API. `getItemsByIdsAsync` on `principals`/`siteUsers`/`siteGroups` still
  returns results aligned to the ids asked for, `null` for a miss.

- [ ] **Step 1: Write the failing tests:**
  - `"by-ids on a principal source is one filtered collection read, not one getById per id"` —
    ids `[6, 12]` on `siteUsers` → one query, `filter` `"Id eq 6 or Id eq 12"`, no `id`.
  - `"by-ids stays aligned to the ids asked for, null for misses"` — `[6, 999, 12]`.
  - `"by-ids chunks by the query-string budget"` — 400 ids produce more than one query and
    every id is answered.
  - `"a batched itemsByIds op on a principal source sends filtered reads"`.

- [ ] **Step 2: Run to verify they fail**
      Run: `npx vitest run test/SharePointProvider.providerSource.test.ts`
      Expected: FAIL on the new cases (queries show `getById`).

- [ ] **Step 3: Implement.** Chunk ids by the budget (floor at 1, as `IncludeResolver`
      does); per chunk one filtered `principalCollection(...).select(...).filter(...)` read
      (with `Owner` expand when Task 4 requires it); index results by `Id` and align. Translate
      `Id` through `outboundColumn` (the UIL spells it `Id` too).

- [ ] **Step 4: Run the pnpjs suite**
      Run: `npm test -w @speel/pnpjs`
      Expected: PASS, including every pre-existing by-ids test.

- [ ] **Step 5: Commit** — `perf(pnpjs): read principals by id as chunked filtered reads`

---

### Task 6: Identity — membership through the context; drop the provider member reads

**Files:**

- Modify: `packages/speel-identity/src/IdentityDbContext.ts` (`siteGroupMembers` set)
- Modify: `packages/speel-identity/src/index.ts` (re-export `SiteGroupMember`)
- Modify: `packages/speel-identity/src/GroupManager.ts` (`members`, `allWithMembers`)
- Modify: `packages/speel-identity/src/IIdentityProvider.ts` (remove `getGroupMembersAsync`, `getGroupsWithMembersAsync`)
- Modify: `packages/speel-identity/src/testing/FakeIdentityProvider.ts`, `packages/speel-pnpjs/src/identity/SharePointIdentityProvider.ts` (remove the two implementations)
- Modify: `packages/speel-identity/test/harness.ts` (`seedMembership(h, groupId, userId)` seeds both fakes)
- Test: `packages/speel-identity/test/GroupManager.test.ts`, `IdentityDbContext.principals.test.ts`, `FakeIdentityProvider*.test.ts`, `packages/speel-pnpjs/test/SharePointIdentityProvider.test.ts` (update/remove cases for the removed methods)

**Interfaces:**

- Consumes: Tasks 1–2 (`SiteGroupMember`, fake `seedGroupMember`, flag on seeds).
- Produces: `GroupManager.members(ref): Promise<SiteUser[]>` and
  `allWithMembers(): Promise<GroupMembership[]>` — same signatures as today.

- [ ] **Step 1: Write/adjust the failing tests** in `GroupManager.test.ts` (switch
      `h.ids.seedMembership` to the harness `seedMembership`):
  - `"members() throws naming the group when its membership is hidden"` —
    `InvalidOperationException`, message matches `/Auditors/` and `/not visible/`.
  - `"allWithMembers() returns a hidden group with members [] and its flag false"`.
  - `"allWithMembers() survives a hidden group among visible ones"` (#128).
  - Keep: members by title/id/entity; every group with its members; empty group → `[]`.
  - `IdentityDbContext.principals.test.ts`: `"declares siteGroupMembers, read-only"`.

- [ ] **Step 2: Run to verify they fail**
      Run: `npm run build -w @speel/core && npx vitest run test/GroupManager.test.ts` (in `packages/speel-identity`)
      Expected: FAIL on the hidden-membership cases.

- [ ] **Step 3: Implement.** `members`: resolve the id, then
      `db.siteGroups.asNoTracking().where((b) => b.Id.eq(id)).include((g) => g.Members).thenInclude((m) => m.User).firstOrDefaultAsync()`;
      throw `InvalidOperationException(\`Membership of '${title}' is not visible to the current user.\`)`when`CanCurrentUserViewMembership === false`; map to the defined `m.User`s.
`allWithMembers`: `db.siteGroups.asNoTracking().include(…Members).thenInclude(…User).toArrayAsync()`→`{ group, members }`. Remove the two `IIdentityProvider`methods, both
implementations, and their now-dead tests; update the`GroupManager` class doc
      ("membership … goes through the seam") to say membership reads through the context.

- [ ] **Step 4: Run the full gate**
      Run: `npm run verify`
      Expected: PASS (builds, node-ESM check, typecheck, all tests, registry, sample build).
      Then `npm run format:check` — PASS.

- [ ] **Step 5: Commit** — `feat(identity)!: group membership reads through the context; hidden membership no longer fails allWithMembers (#128, #129)`

---

### Task 7: Changeset, docs delta, live conformance

**Files:**

- Create: `.changeset/site-group-members.md`
- Modify: `packages/speel-core/docs/shapes.md`, `packages/speel-identity/docs/identity.md`, `packages/speel-pnpjs/docs/principals.md` (Capabilities sections; keep each within 100–250 lines and its four H2s)

- [ ] **Step 1: Changeset** —

  ```md
  ---
  "@speel/core": minor
  "@speel/pnpjs": minor
  "@speel/identity": minor
  ---
  ```

  Body: `SiteGroupMember` + `SiteGroup.Members`/`Owner`/`CanCurrentUserViewMembership`;
  the `siteGroupMembers` source; `allWithMembers()` no longer fails on hidden membership
  (#128); **breaking:** `IIdentityProvider.getGroupMembersAsync` and
  `getGroupsWithMembersAsync` removed — membership reads go through the context.
  Run: `npm run check:changeset` — PASS.

- [ ] **Step 2: Docs delta** (the branch's one document step). Re-read each package's
      `src/index.ts` exports before writing. `shapes.md`: the join shape and why membership is
      a join row; `identity.md`: membership through `include`, hidden reads as `[]` + flag,
      `members()` throws; `principals.md`: the `siteGroupMembers` source, its one filter, the
      `OwnerId` projection, by-ids as filtered reads. Canonical examples change only if the
      80% case did (it did not).
      Run: `npm run format:check` — PASS.

- [ ] **Step 3: Commit** — `docs: SiteGroup members and owner (#129)`

- [ ] **Step 4: Live conformance (ask the user first).** Ask before starting
      `npm run dev` in `samples/spfx-sample` (outside the sandbox). With the serve up, run the
      conformance suite on `AdminDashboard.aspx` (`window.pd.conformance`) and report every new
      case's result. Fix failures on the branch before handing off.
