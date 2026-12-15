---
"@speel/identity": minor
"@speel/pnpjs": minor
---

`identity.permissions.for(resource).securable()` reads any resource's permission snapshot — unique or inheriting, and every assignment — in the shape the reconcile engine takes, so `diffSecurable`/`planOperations`/`applySecurables` work on a web, a list or an item by id (a folder, for one), not only on an entity read with the securable expand. `IIdentityProvider` gains `getSecurableAsync`, a required member: a third-party identity provider must implement it; `FakeIdentityProvider.seedResourceSecurable` states a resource's snapshot, and applied break/grant/revoke/reset operations now update it.
