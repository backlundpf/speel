---
"@speel/pnpjs": patch
---

Permission reads (`securable()`, `assignments()`, `effectivePermissions`/`hasPermission`) no longer come from the browser's HTTP cache. PnP revalidates GETs by ETag, and a permission change does not change an item's or list's ETag, so a re-read right after breaking inheritance or granting could return the state from before the change.
