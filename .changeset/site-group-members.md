---
"@speel/core": minor
"@speel/pnpjs": minor
"@speel/identity": minor
---

Group members and owner load through the include tree (#129), and reading every group's members no longer fails when one group's membership is hidden (#128).

- `@speel/core`: new canonical shape `SiteGroupMember` (`GroupId`, `UserId`) on the `siteGroupMembers` provider source. `SiteGroup` gains `Members` (inverse collection over it), `Owner` (a `Principal`, over `OwnerId`) and `CanCurrentUserViewMembership`. `include((g) => g.Members).thenInclude((m) => m.User)` loads a group's users; a group whose membership the current user may not see loads `Members: []` with the flag `false`.
- `@speel/pnpjs`: serves `siteGroupMembers` from batched `sitegroups(n)/users` reads (by `GroupId` only; a hidden group's 403 yields no rows without failing the others), projects `OwnerId` and `CanCurrentUserViewMembership` on `siteGroups` reads, and reads principals by id as chunked filtered reads instead of one request per id.
- `@speel/identity`: `IdentityDbContext` declares `siteGroupMembers`. `groups.members()` and `groups.allWithMembers()` read through the context; `allWithMembers()` returns a hidden group with `members: []`, and `members()` throws for one. `groupsFor()`, `associated()` and `create()` return groups carrying `OwnerId` and the flag, read through the `siteGroups` set.
- **Breaking:** `IIdentityProvider.getGroupMembersAsync` and `getGroupsWithMembersAsync` are removed — membership reads go through the storage provider's `siteGroupMembers` source. Custom identity providers drop both methods.
- **Breaking (testing):** `IProviderConformanceHarness` gains a required `groupMembership()` fixture — a visible group with members (and optionally an empty one), found without the provider under test.
