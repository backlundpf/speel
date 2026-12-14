---
"@speel/core": patch
---

`ChangeTracker.hasChanges()` runs `detectChanges()` first, as EF Core's `HasChanges()` does: a plain property edit on a tracked entity now counts, and a reverted edit doesn't, without the caller detecting changes first. A save guarded by `if (ctx.changeTracker.hasChanges())` no longer skips a pending edit (#145).
