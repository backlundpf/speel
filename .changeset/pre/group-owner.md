---
"@speel/pnpjs": patch
---

`groups.create(title, { owner })` and `groups.setOwner(group, owner)` now work when the owner is a group, such as the site's Owners. SharePoint used to accept the change without making it, so the group stayed with whoever created it while speel reported success. The owner is now read back, and a change SharePoint did not make rejects: `create` with `GroupOwnerNotSetException`, `setOwner` with the reason. An app that set group owners through CSOM itself can stop.

Groups created before this with a group as `owner` still belong to their creator. Set them again with `setOwner`.
