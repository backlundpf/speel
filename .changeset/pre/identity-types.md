---
"@speel/identity": minor
---

Types that were declared twice now have one declaration. Breaking, at the type level only:

- `RoleUpdate` is gone; use `RoleDefinitionChanges`, which now rejects `permissions` together with `add`/`remove`.
- `PlannedOperation` is a discriminated union: `principal` and `role` are required on a `grant` or `revoke` and absent on a `break` or `reset`. Check `kind` before reading them (`op.kind === "grant" || op.kind === "revoke"`): reading `op.principal` or `op.role` from an unnarrowed operation no longer compiles. Code that builds a grant or revoke must pass both.

`permissions.for(resource).assignments()` also reads role bindings that arrive wrapped as `{ results: [...] }`, as `securable()` already did.
