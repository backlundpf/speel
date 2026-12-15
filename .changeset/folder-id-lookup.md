---
"@speel/core": minor
"@speel/pnpjs": minor
---

`DbSet.getFolderIdAsync(path)` returns a folder's list-item id (or `null` when no folder is at that path), so a folder can be addressed wherever an item is taken — `itemIn(list, id)` permissions, for one. `IFileSystem` gains `getFolderIdAsync`; the PnPjs provider and the core fake implement it, and the provider conformance suite checks it. A third-party storage provider that implements `IFileSystem` must add `getFolderIdAsync`: until it does, `hasFileSystem` is false for it and every folder and file operation refuses it.
