# SiteGroup members and owner — design

Issues: #129 (SiteGroup navigations), #128 (`allWithMembers` fails when any group's
membership is hidden). Both land on one branch, `feat/site-group-members-129`.

## Intent

A list row that points at a SharePoint group should be able to load that group's members
in the same query, through the include tree, like any other related data:

```ts
const teams = await ctx.teams
  .include((t) => t.AccessGroup) // Person/Group column → SiteGroup (works today)
  .thenInclude((g) => g.Members) // SiteGroup → SiteGroupMember[]   (new)
  .thenInclude((m) => m.User) // SiteGroupMember → SiteUser      (new)
  .toArrayAsync();
```

A group's owner should be loadable the same way (`include((g) => g.Owner)`), as a real
principal rather than the `OwnerTitle` display string it is today.

Today membership is reachable only through `identity.groups.members()` /
`allWithMembers()`, which return plain arrays outside the context, and `allWithMembers()`
fails outright when the current user cannot see one group's membership (#128).

## Goals

- `SiteGroup.Members` and `SiteGroup.Owner` load through `include` / `thenInclude` and
  through explicit loading (`ctx.entry(g).collection((g) => g.Members).loadAsync()`,
  `ctx.entry(g).reference((g) => g.Owner).loadAsync()`), tracked and identity-mapped like
  every other navigation.
- A group whose membership the current user cannot see does not fail the read: its
  `Members` is `[]`, and `CanCurrentUserViewMembership === false` on the group says why.
- `GroupManager.members()` / `allWithMembers()` read through the same path, so #128 is
  fixed for them too.

## Non-goals

- `g.Members` typed as `SiteUser[]` directly. That needs many-to-many through a join
  entity (EF's skip navigations), a general ORM feature core does not have. A separate
  issue if the extra hop proves annoying.
- The reverse direction (`SiteUser.Groups`, "which groups is this person in"). The join
  entity makes it possible later; not built here. `groups.groupsFor()` keeps its current
  provider call.
- Membership writes through the entity API. `SiteGroupMember` is a provider source, so it
  is read-only like `siteUsers` / `siteGroups`; `identity.groups.addMember` /
  `removeMember` stay the writes.
- Inline `.expand((g) => g.Members)`. Provider sources keep rejecting `expand`; the
  include tree is the way in.

## Anti-goals

- **Core must not grow SharePoint-shaped surface.** No new navigation kind, no new read
  operation, no per-parent "unavailable" result in the provider contract. Core stays
  provider-agnostic: membership is modelled the way any database would model it — a join
  table — and everything SharePoint-specific lives in `@speel/pnpjs`.
- Hidden membership must never fail other groups' reads or drop a group row.

## Approaches considered

1. **A new provider-resolved navigation kind in core** (`@Related`, a `related` read
   operation, per-parent `null` for unreadable). Gave `g.Members: SiteUser[]` directly and
   "unloaded" for hidden membership. Rejected: it widens core's provider contract to fit a
   SharePoint quirk.
2. **A synthesized `MemberIds` column on every group row** (multi-value FK over
   `$expand=Users/Id`). Rejected: every group read pays for membership; one hidden group
   fails the whole `siteGroups` read (#128 again) or drops the group row from a by-id
   batch; two round trips. Making it on-demand would need new core machinery anyway.
3. **A join entity (chosen).** `SiteGroupMember(GroupId, UserId)` as a provider-sourced
   canonical shape; `SiteGroup.Members` is a plain inverse collection over it. Only
   existing navigation kinds. The SharePoint provider answers the new source from
   `sitegroups(n)/users`. Cost: one extra `thenInclude` hop; hidden membership reads as
   `[]` plus a flag rather than "unloaded".

## Design

### Core (`@speel/core`)

New canonical shape next to `SiteGroup`, exported from `src/index.ts`:

```ts
/** One user's membership in one SharePoint group — a join row. */
@Entity({ source: { kind: "provider", key: "siteGroupMembers" } })
export class SiteGroupMember {
  @Key public Id?: number = undefined; // synthesized by the provider; opaque
  @ManyToOne(() => SiteGroup, {
    foreignKey: "GroupId",
    inverse: (g) => g.Members,
  })
  readonly Group?: SiteGroup = undefined;
  readonly GroupId?: number = undefined;
  @ManyToOne(() => SiteUser, { foreignKey: "UserId" })
  readonly User?: SiteUser = undefined;
  readonly UserId?: number = undefined;
}
```

`SiteGroup` gains:

```ts
@BooleanField() public CanCurrentUserViewMembership?: boolean = undefined;

@OneToMany(() => SiteGroupMember, { inverse: (m) => m.Group })
readonly Members?: SiteGroupMember[] = undefined;

@ManyToOne(() => Principal, { foreignKey: "OwnerId", systemGenerated: true })
readonly Owner?: Principal = undefined;
readonly OwnerId?: number = undefined;
```

`Owner` targets the base `Principal` (the `principals` source, the User Information List)
because an owner is a user or a group; `PrincipalType` discriminates. No polymorphic
materialization into `SiteUser` / `SiteGroup`.

The conformance suite gains cases for the `siteGroupMembers` source: a `GroupId in [...]`
read returns each group's rows with `GroupId`/`UserId`; an include from `SiteGroup`
through `Members` to `User` assembles; a group with no members yields `[]`.

No changes to navigation kinds, `IReadOperation`, the include planner, or
`IStorageProvider`'s method set.

### SharePoint provider (`@speel/pnpjs`)

- **New source key `siteGroupMembers`** in `principalSources.ts`. Columns: `Id`,
  `GroupId`, `UserId`. It accepts exactly the filter the include planner and the inverse
  explicit loader send — `GroupId eq n` / `GroupId in [...]` (an `or` of `eq`s after
  translation) — and throws `QueryTranslationException` for anything else ("filter
  siteGroupMembers by GroupId only"). No `$orderby` support beyond none.
- **Read:** one batch entry per requested group id,
  `sitegroups/getById(n)/users?$select=Id`. Each returned user becomes
  `{ Id: <packed>, GroupId: n, UserId: user.Id }`. A paged items read against this source
  returns everything in one page (no continuation). A requested id that is not a group
  (404) yields no rows.
- **Hidden membership:** a group's entry answers `403` with
  `-2147024891, System.UnauthorizedAccessException` while the batch and the other entries
  succeed (live check 1). That entry yields no rows for its group. Any other error still
  fails the read. The group row's `CanCurrentUserViewMembership` is what tells hidden from
  empty; the member read itself does not consult it.
- **Synthesized `Id`:** `GroupId * 2^26 + UserId`, a safe integer while both ids are below
  2^26 (site principal ids are sequential and far below that). Throw if an id exceeds it
  rather than collide.
- **`siteGroups` reads** add `CanCurrentUserViewMembership` to the column map and project
  the owner: `$expand=Owner&$select=Owner/Id`, mapped inbound to `OwnerId`. `OwnerId` and
  `CanCurrentUserViewMembership` are `null` (uncarried) on `principals` / `siteUsers`.
  `OwnerId` is refused in `$filter` / `$orderby`.
- **Every `SiteGroup` record is the same shape, however it was read** (design call). The
  identity provider's raw group reads — `getUserGroupsAsync`, `getAssociatedGroupsAsync`,
  `createGroupAsync` (its returned record) — also select `CanCurrentUserViewMembership`
  and project `Owner/Id` → `OwnerId`, in `SharePointIdentityProvider` and
  `FakeIdentityProvider` alike, so `ctx.entry(g).reference((g) => g.Owner)` works on a
  group from `groupsFor()` / `associated()` / `create()` too.
- **Principal by-ids reads become filtered reads** (design call). Today an `itemsByIds`
  read against a principal source is one `getById` sub-request per id, so the
  `thenInclude((m) => m.User)` hop over a 3,000-person group would be 30 batches of 100.
  Principal-source `itemsByIds` reads switch to chunked `Id eq a or Id eq b …` filtered
  reads, sized by the existing `maxInFilterValues` query-string budget. Provider-internal;
  it also speeds up every person-column include. Missing ids are still simply absent.
- **`FakeStorageProvider`** (core's testing fake) serves `siteGroupMembers` from a
  membership registry seeded alongside its principals (`seedGroupMember(groupId,
userId)` or similar), honours a "hidden" flag per group (no rows, and
  `CanCurrentUserViewMembership: false` on the group), and projects `OwnerId`.

### Identity (`@speel/identity`)

- `IdentityDbContext` declares `public siteGroupMembers = this.set(SiteGroupMember);`
  alongside the other principal sets, and re-exports `SiteGroupMember` like the others.
- `GroupManager.members(ref)` → resolve the id, then read the group with
  `include((g) => g.Members).thenInclude((m) => m.User)`, mapped to `SiteUser[]`.
  **Hidden membership throws** (design call): `members()` returns bare `SiteUser[]`, with no
  group object to carry the flag, so `[]` would be indistinguishable from an empty group.
  When the group's `CanCurrentUserViewMembership` is `false` it throws an
  `InvalidOperationException` naming the group ("membership of 'X' is not visible to the
  current user"). This matches today's behaviour (the raw `users()` call fails) and keeps
  the return type.
- `GroupManager.allWithMembers()` →
  `db.siteGroups.include((g) => g.Members).thenInclude((m) => m.User)`, mapped to the
  existing `GroupMembership { group, members }` shape. A hidden group appears with
  `members: []`; `group.CanCurrentUserViewMembership` tells it apart.
- `IIdentityProvider.getGroupMembersAsync` and `getGroupsWithMembersAsync` are removed
  (no remaining caller), along with their implementations in `SharePointIdentityProvider`
  and `FakeIdentityProvider`. `getUserGroupsAsync` stays.

### Release

Changesets: `minor` across the fixed group (removing two `IIdentityProvider` methods is
breaking for custom identity providers).

### Docs (document step, once, at the end of the branch)

- `packages/speel-core/docs/shapes.md`: `SiteGroupMember`, `SiteGroup.Members` / `Owner`.
- `packages/speel-identity/docs/identity.md`: Capabilities — membership through the
  context; hidden membership reads as `[]` + flag.
- `packages/speel-pnpjs/docs/principals.md`: the `siteGroupMembers` source, its one
  supported filter, the `OwnerId` projection.

## Live verification (done 2026-12-07, before planning)

Run by a non-admin user (`IsSiteAdmin: false`) from the browser console on a second site
collection, ~40 groups, all owned by one SharePoint group (id 7, which owns itself).

| Check                                                                | Result                                                                                                                                                          |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. A denied `getById(n)/users` entry fails only itself in a `$batch` | **Pass.** Batch 200; hidden group's entry `403 Forbidden`, code `-2147024891, System.UnauthorizedAccessException`; visible group's entry 200 with its member.   |
| #128. `siteGroups?$expand=Users` with one hidden group               | **Fails whole** (403, `E_ACCESSDENIED`), confirming #128.                                                                                                       |
| 2. An owner can be read by id from the UIL                           | **Pass** for a group owner (content type `0x010B`), self-owned included. No user-owned group existed; a user who owns a group is on the site and so in the UIL. |
| 3. `$expand=Owner&$select=Owner/Id` on `siteGroups`                  | **Pass** (200; `Owner/Id`, `Owner/PrincipalType` = 8).                                                                                                          |
| 4. `CanCurrentUserViewMembership` readable on `siteGroups`           | **Pass** (boolean on every group).                                                                                                                              |

Fallback if a user-owned group turns out not to resolve through the UIL: `Owner` / `OwnerId`
move to a follow-up issue and `Members` ships alone; the core shape for `Members` does not
change.

## Conformance

The new cases run in both places the suite runs: the core unit test against
`FakeStorageProvider`, and live through the sample's conformance harness.
`IProviderConformanceHarness.principals()` grows fixtures for a group with known members
and an empty group, and the sample's conformance builder supplies them. The hidden-group
case is fake-only: the live harness runs as one account.

## Left to the builder

- Exact name of the fake's membership seed helper and how identity tests compose
  `FakeStorageProvider` membership with `FakeIdentityProvider`'s staged
  `addMember`/`removeMember` (reads now come from the storage fake).
- Batch chunking for `siteGroupMembers` reads (reuse `BATCH_REQUEST_LIMIT`).
- Whether migrations' snapshot needs anything for a new provider-sourced entity (check
  `snapshot.ts`'s provider-source handling; expected: nothing).
- How the denied entry is recognized: status 403 is enough; matching the server code
  `-2147024891` as well is the builder's call.
