---
"@speel/identity": minor
"@speel/pnpjs": minor
---

`groups.create(title, { owner })` sets the new group's owner (a user or a group) before returning, and `groups.setOwner(group, owner)` sets it later. An owner failure after the group exists rejects with `GroupOwnerNotSetException`, carrying the created group, so a caller finishes with `setOwner` rather than creating again. `IIdentityProvider` gains `setGroupOwnerAsync`; `FakeIdentityProvider` gains `failNext(op)` to make one immediate call fail.
