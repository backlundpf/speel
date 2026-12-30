# Permissions

## What & when

Reach for this when the question is **"may they do this?"** or the intent is **"change who can."**

The first is `authorization.hasPermission('update', contract)`: a permission by name, and the
row, entity type or root it applies to. How the platform stores the answer stays in the provider.

The second — changing permissions — is where the staging matters. Setting up a resource is
rarely one call: you break inheritance, then grant who should keep access. Those have to
arrive in that order; a half-applied version of them is a resource nobody can reach.

Identity declares only what every platform has. SharePoint's own permission names, role kinds,
`web()`/`list()`/`itemIn()` and platform-managed roles are on
[`@speel/pnpjs`'s identity page](../../speel-pnpjs/docs/identity.md).

## Canonical example

```ts
import { SharedTableView } from "@speel/core";
import { initSpeelIdentity } from "@speel/identity";
import { useSharePointIdentity } from "@speel/pnpjs"; // or another provider package's factory

const identity = initSpeelIdentity(db, (b) =>
  b
    .useProvider(useSharePointIdentity(this.context))
    .addPolicy("PublishViews", (p) =>
      p.requirePermission("create").on(SharedTableView),
    ),
);

// Asking — the common case, and the only identity call most pages make.
if (await identity.authorization.authorize("PublishViews")) {
  showPublishButton();
}
if (await identity.authorization.hasPermission("update", contract)) {
  showEditButton();
}

// Changing — one intention, staged, applied together.
identity.permissions
  .for(contract)
  .breakInheritance()
  .grant("Internal Auditors", "Contribute")
  .grant(owner, "Full Control");

await identity.saveChangesAsync();
```

## Capabilities

**Resources.** Everything that takes a resource takes the same `ResourceRef`: an entity (its
row), an entity type (the source it is stored in), `row(Contract, 7)` when you have the id and
not the entity, or `root()` for everything the context reaches. An entity's source and id are
read from the model when they are needed, so a staged change can name something the same batch
is about to touch. A provider package may add helpers for sources no entity type is mapped to.

**Asking.** `authorization.hasPermission(kind, resource?, user?)` defaults to the root and the
current user. `effectivePermissions(resource?, user?)` returns the whole answer as a
`ReadonlySet` of names, for surfaces that display capability rather than branch on one.

**The names** are `read`, `create`, `update`, `delete` and `managePermissions`, plus whatever the
provider package adds to `PermissionNames`. They are a union type, so a typo is a compile error
rather than a silent `false`, and a platform's own names exist only when its package is imported.

**One round trip per resource.** The whole set is fetched once per resource-and-user and cached,
so a page asking four questions about one source pays for one call. `saveChangesAsync` clears
the cache; `authorization.clearCache()` does it by hand.

**Policies** name a question where the app is configured, so it is asked by name everywhere
else rather than re-derived slightly differently in three components:

```ts
b.addPolicy("PublishViews", (p) =>
  p.requirePermission("create").on(SharedTableView),
)
  .addPolicy("Auditor", (p) => p.requireGroup("Internal Auditors"))
  .addPolicy("OwnerOrAdmin", (p) =>
    p.require(
      async (ctx) =>
        (await ctx.hasPermission("managePermissions")) ||
        (await ctx.isMember("Owners")),
    ),
  );
```

All requirements must hold, and the first failure short-circuits the rest. `on(resource)` fixes
the scope, which is otherwise the root; a resource given to `authorize` wins over either.
Re-registering a name replaces it, which is how a host overrides a policy a shared module declared.

**Changing.** `permissions.for(resource)` returns a chainable handle with `breakInheritance`,
`resetInheritance`, `grant`, and `revoke` — all staged. A break keeps the inherited assignments
unless `copyExisting` is false, and `resetDescendants` also makes everything below inherit again.
Principals and roles take the same permissive references as everywhere else: an entity, an id, a
login name, or a role name. What a save reports is on the [identity page](identity.md).

**Reading who holds what.** `assignments()` and `securable()` on the same handle read
immediately. An assignment is `{ member, roles }`: a `Principal`, whose `PrincipalType` tells a
user from a group, and the role names it holds, including any the platform assigned itself. An
entity query on a context extending `IdentityDbContext` carries the same thing in its one read:

```ts
const responses = await ctx.responses
  .where((b) => b.ReqNumId.eq(requestId))
  .expand((x) => x.RoleAssignments)
  .toArrayAsync();
responses[0]?.RoleAssignments; // RoleAssignment[]: { member, roles }
responses[0]?.HasUniqueRoleAssignments; // boolean, loaded by the same expand
```

**Reconciling.** When the app states what a securable SHOULD grant, the engine compares and
converges — diff, plan, batched apply:

```ts
const options = { ignoreRoles: SYSTEM_ROLES }; // from the provider package
const desired: DesiredPermissions = {
  inherits: false,
  assignments: [{ member: office, roles: ["Contribute"] }],
};
const report = diffSecurable(entity, desired, options); // "matches" | "drift", with differences
if (report.status === "drift") {
  const plan = planOperations(entity, desired, options);
  const [result] = await applySecurables(identity, [
    { resource: entity, plan },
  ]);
  if (result && !result.ok) console.warn(result.message, result.failures);
}
```

- **Diff and plan are pure.** The actual state arrives ON the securable: an entity read with the
  expand, or `await permissions.for(resource).securable()` for any other resource.
- **`ignoreRoles` names the roles the platform assigns itself.** They are never compared and never
  revoked. It is required because forgetting it would do silent harm; without such roles, pass `[]`.
- **The plan is what runs.** An inheriting securable breaks and grants the full set; a unique one
  revokes, then grants, or plans a lone reset. Render it in a confirmation dialog.
- **Apply adds one thing.** A platform may leave the caller holding a role after a break. Unless
  the plan grants the caller that role, apply revokes it in a second save after the grants.
- **`applySecurables` stages every plan and saves once.** Results align with the input. One that
  did not land whole has `ok: false`, its `applied` count, a `message` for the user, and `failures`
  with each `outcome`; the caller keeps the automatic role there, so a re-run can converge it.
  `applySecurable` is one-entry sugar.

**Provisioning permission levels.** `identity.roles` has `create`, `clone`, `update` and `delete`
for the levels themselves. The usual case is a built-in with one addition:

```ts
await identity.roles.clone("Contribute", "Contribute + Manage Permissions", {
  add: ["managePermissions"],
});
```

These writes are immediate, unlike a grant: a caller provisioning a level needs its id back.
`update` takes either `permissions` (the whole set) or `add`/`remove` (a delta), never both. Every
write folds its result into the cached catalogue, so the next `getByName` sees it.

**Testing.** With `@speel/identity/testing`, `seedSecurable(provider, list, id, { unique,
assignments })` states what an entity's expand loads from `FakeStorageProvider`.
`FakeIdentityProvider.seedResourceSecurable` states what `securable()` reads, and applied
operations update it. `seedPermissions(resource, names)` answers `hasPermission`; the fake does
not know that two names mean the same thing, so **seed the name the code asks for**. Set
`callerRoleOnBreak` to exercise the revoke after a break.

## Boundaries & gotchas

**Ordering is imposed, not preserved.** Within a resource the save applies inheritance breaks,
then revokes, then grants, then inheritance resets — whatever order you staged them in. This is
the point of the whole mechanism: **a grant on a resource that still inherits does not fail, it
edits the parent's assignments**, quietly widening access somewhere you were not looking.
Resets go last for the same reason. Order alone does not prevent it, though: if the platform
refuses the break itself, later grants on that resource are still sent and widen the parent, so
check the failures. Staging a reset _and_ a grant on one resource is incoherent
whichever way it runs; reset-last makes that visible instead of silent.

**Groups apply in the order they were first touched**, and membership changes — which name no
resource — keep their own relative order and interleave with resource work. So adding people to
a group before granting that group access still does what it reads like.

**Address a source one way within a save.** A type bound to its list by id and the same list named
by title are two resources to the save, so their operations are not ordered together.

**`undefined` is not "omitted".** `hasPermission("update", contract)` with a contract that has not
loaded must not answer for the root, so it does not compile, and throws if a cast lets it through.
Omit the argument or pass `root()` to mean the root.

**A resource that cannot be resolved fails before anything is sent** — an unsaved entity, or a
type not mapped to a list — and is reported as a failed operation while the rest of the save goes on.

**Reconciling an un-expanded entity throws.** An entity read without the expand would otherwise
diff as "inherits, holds nothing". `[]` after the expand is real; only `undefined` means not loaded.
A securable with either member missing is refused too, because half an answer proves nothing.

**The snapshot is live-read only.** A cache config naming `RoleAssignments` throws at model build:
a plan made against a stale snapshot would mis-apply.

**One apply call at a time.** The queue is shared, so two concurrent `applySecurables` calls
would take each other's staged operations. Batch everything into one call.

**There is no `hasRole`, deliberately.** Answering it means reading the resource's assignments and
checking every group the user is in, and it is wrong whenever the role arrived through a directory
group whose members the site cannot list. `hasPermission` is one round trip and correct however
the access was acquired. For displaying who holds what, read `assignments()`.

**Asking is a client-side answer to a server-side question**, right for showing and hiding UI and
not a security boundary: the platform enforces the real one.

**`update` and `delete` refuse a built-in level** — any role with a `Kind`. Re-permissioning or
deleting one is irreversible site damage; clone it instead. Deleting a level of your own drops the
assignments that name it.

**A second `SpeelIdentity` holds a second role catalogue.** A write through one leaves the other
stale until its `roles.clearCache()`, as does a write whose answer never arrives.
