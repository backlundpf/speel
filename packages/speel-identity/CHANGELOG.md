# @speel/identity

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
