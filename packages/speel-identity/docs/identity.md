# Identity

## What & when

Reach for `@speel/identity` when your app needs to know **who is using it** and **what they
belong to**: showing the signed-in user, branching on group membership, resolving a person
from a directory search, or changing who is in a group. The principal _types_ —
`Principal`, `SiteUser`, `SiteGroup` — are `@speel/core`'s canonical shapes (re-exported here,
so either import works); this package owns everything that _does_ things with them.

The platform already owns all of this. This package is the front door to it, in words that do not
depend on which platform it is: an `IIdentityProvider` does the talking. `@speel/pnpjs` ships
SharePoint's, and [its identity page](../../speel-pnpjs/docs/identity.md) covers what SharePoint
adds.

It is a **sibling** of your `DbContext`, constructed separately and held alongside it — and
that context extends `IdentityDbContext`, which is where the principal sets it reads are
declared. Identity depends on things core does not have (a signed-in user, a directory to
search), and the migrations CLI constructs contexts directly with a stub provider — anything
hung off the context builder would simply be absent there.

For "may they do this" and for changing who can, see [permissions](permissions.md) — the same
identity object, the same staged save.

## Canonical example

```ts
import { initSpeelIdentity } from "@speel/identity";
import { useSharePointIdentity } from "@speel/pnpjs"; // or another provider package's factory

// `db` extends IdentityDbContext — the principal sets live there.
const identity = initSpeelIdentity(db, (b) =>
  b.useProvider(useSharePointIdentity(this.context)),
);

// Who is this?
const me = await identity.users.me();
console.log(me.Title, me.Email);

// What do they belong to?
if (await identity.groups.isMember("Internal Auditors")) {
  showAuditorTools();
}

// Change it — staged, then applied together.
identity.groups.addMember("Internal Auditors", newcomer); // a search hit, or a login name
identity.groups.removeMember("Reviewers", me);
await identity.saveChangesAsync();
```

## Capabilities

**The current user.** `users.me()` returns a `SiteUser` and caches it for the life of the
`SpeelIdentity` — a page lives minutes and the answer does not change within one. A _failed_
lookup is evicted rather than cached, so one transient error does not poison every later call.
`users.clearCache()` forces the next call to ask again.

**The principal types.** `Principal` (`Id`, `Title`, `LoginName`, `Email`, `PrincipalType`),
`SiteUser extends Principal` and `SiteGroup extends Principal` (adds `Description`,
`OwnerTitle`, `CanCurrentUserViewMembership`, and the `Members`/`Owner` navigations) are
`@speel/core`'s decorated entities against the provider's `principals`, `siteUsers` and
`siteGroups` sources; a person navigation targets one (`@ManyToOne(() =>
SiteUser)`) and it joins any model by reference, and `SpeelEntity`'s `Author`/`Editor` target
`SiteUser` on every context, identity or not. What `IdentityDbContext` adds is the **sets** —
`ctx.principals`, `ctx.siteUsers`, `ctx.siteGroups`, `ctx.siteGroupMembers` — beside `userSettings`, so the directory is
queryable like any entity (`ctx.siteGroups.where((g) => g.Title.startsWith("Audit"))`). They are
read-only through the entity API; `users.ensure` and `groups.create` are the writes. An app that
wants its own principal type subclasses a shape on the same source (`Employee extends SiteUser`)
— see core's [permissions page](../../speel-core/docs/permissions.md).

**Users.** `getById`, `getByLoginName`, `getByEmail`, and `all()` read the `siteUsers` set.
`ensure(loginName)` goes through the identity provider (`ensureUserAsync`) to resolve a login
to a site user, provisioning the site-user record if the person has never visited — which is
what you need before granting them anything.

**Directory search.** `users.search(query)` is wider than the site's user list: it reaches the
platform's directory, so someone who has never visited the site is still findable. Results come
back as `Principal`, the same type a Person/Group field materializes into, so a search hit can
be assigned straight to a field value. This is the natural implementation for `@speel/react`'s
`peopleSearch` prop, replacing the per-app resolver.

**Groups.** `groups.getByName(title)` and `all()` read the `siteGroups` set — the one place a
group's `Description` and `OwnerTitle` come from. `groupsFor`, `associated` and `create` read
their groups back through the same set, so every `SiteGroup` here carries `OwnerId` and
`CanCurrentUserViewMembership`; `isMember` needs only ids and skips that read.

**Group membership, both directions.** `groups.members(group)` lists who is in a group;
`groups.groupsFor(user?)` lists what a user belongs to. `groups.isMember(group, user?)` asks
the question directly, and asks it via the _user's_ groups rather than the group's members —
a person belongs to a handful of groups, while a group can hold thousands of people.

Membership reads through the context — the same `include((g) => g.Members).thenInclude((m) =>
m.User)` any query can write. `groups.allWithMembers()` answers "every group and everyone in it"
as one include (the groups, then every group's members, batched), which is the shape an
administration screen wants. A group whose membership the current user may not see comes back
with `members: []` and `group.CanCurrentUserViewMembership === false` — it never fails the
others. `groups.members(group)` has no group to carry that flag, so it **throws** for a hidden
group rather than answer `[]`.

`groups.create(title)` makes a group and returns it. It is the one mutation here that does not
stage — `saveChangesAsync` reports a tally rather than entities, and the reason to create a
group is to reference the thing you just made. A duplicate title is an error, not an idempotent
no-op; `get()` first if you want to handle that yourself. `create(title, { owner })` sets the
owner — a user or a group, such as the site's Owners — before returning; `groups.setOwner(group,
owner)` does it later. An owner that does not resolve fails before anything is created. If
the group was created but its owner did not change, `create` rejects with
`GroupOwnerNotSetException`, whose `group` is the created group: finish with `setOwner`, since
creating again would hit "name taken".

`groups.associated()` returns the groups a site comes with, in one read. The provider package
names them (SharePoint's are `owners`, `members` and `visitors`), and each is nullable: a site can
lack one, and whether that matters is the caller's policy rather than this package's business.

**Membership changes.** `groups.addMember(group, user?)` and `groups.removeMember(group, user?)`
stage a change; `saveChangesAsync()` applies it. Adding resolves the person to a login name rather
than an id, so a search hit who has never visited the site can be added as it is.

**Role definitions.** `roles.getByName('Contribute')`, `getById`, `getByKind`, and
`allByName()` resolve the site's role catalogue, which is what a permission grant needs an id
from. A role the platform defines has a `Kind`, a stable name that does not change with the
site's language: `roles.getByKind("administrator")` finds SharePoint's Full Control on a French
site too. A custom role has none. The catalogue is effectively static, so it is cached;
`roles.clearCache()` drops it.

**Permissive references.** Anywhere a user or group is named you may pass an entity, an id, or
a name — and omitting a user means the current one:

```ts
await identity.groups.isMember("Auditors"); // me
await identity.groups.isMember("Auditors", 42); // by id
await identity.groups.isMember("Auditors", login); // by login name
await identity.groups.isMember("Auditors", someUser); // SiteUser or Principal
```

**What a save reports.** `saveChangesAsync` hands every staged operation to the provider in order,
and the provider decides how many fit in a request. When everything landed it returns `applied`;
otherwise it throws `IdentitySaveException` with `applied`, the count known to have landed, and
`failures`, each carrying its `operation`, `error` and `outcome`:

| `outcome` | What happened                                                    | Retry?                                    |
| --------- | ---------------------------------------------------------------- | ----------------------------------------- |
| `failed`  | The platform refused it, or a reference did not resolve          | Fix the cause first; it did not apply     |
| `unknown` | The request carrying it was lost, so it **may have applied**     | Read the current state first, then decide |
| `notSent` | An earlier request was lost, so the provider stopped before this | Yes, after settling what came before it   |

Nothing is re-staged after any of these: repeating an operation that may have applied is your
decision. Keep the order when you do. A `notSent` grant behind an `unknown` break would land on the
parent if the break never happened. `saveChangesAsync({ signal })` can be aborted between requests;
that is a cancellation rather than an outcome, so it re-stages whatever did not land and throws
`SaveAbortedException`, unless a request was also lost, which wins.

**Provider records into principal types.** `toSiteUser`, `toSiteGroup`, and `toPrincipal` type a
record that came from an identity provider rather than a `DbSet`. Records arrive in model spelling
— the key is `Id`, exactly — and values are copied as given, `PrincipalType` included.

**Writing a provider.** Implement `IIdentityProvider`, whose comments are the contract, and:

- Add your names by augmenting `PermissionNames`, `RoleKindNames` and `AssociatedGroupNames` in
  `@speel/identity`. All three are interfaces used for their keys.
- Decode your own permission encoding: `getEffectivePermissionsAsync` returns names, and
  `getSecurableAsync` returns `{ RoleAssignments, HasUniqueRoleAssignments }`.
- Size your own requests in `executeBatchAsync`. Apply operations in order, stop after a lost
  request, and answer every operation: one with no result is reported as `unknown`.
- Set `callerRoleOnBreak` if breaking inheritance leaves the caller holding a role.
- Serve the `roleAssignments` provider source from your storage provider, for
  `.expand((x) => x.RoleAssignments)`: put that same securable shape in the record under
  `RoleAssignments`.

**Testing.** `@speel/identity/testing` ships `FakeIdentityProvider`: seed users, groups, and
membership, then assert against its `calls` log — which is how a test proves staged work reached
the provider, and, before a save, that it did not. `seedAssociatedGroups` takes every name your
provider package declares (`null` for a group the site lacks), and reading them unseeded rejects.
`chunkSize`, `loseChunk` and `onChunk` split a save into requests, lose one, or abort during one.

## Boundaries & gotchas

**Nothing reaches the wire until `saveChangesAsync()`.** `addMember` looks like it did
something and hasn't. `identity.hasChanges` tells you whether anything is staged, and
`identity.pendingChanges` shows what.

**References resolve at save, not at staging.** That is deliberate — it keeps staging
synchronous and lets you reference something created earlier in the same batch — but it means a
typo in a group title surfaces at the save, not at the call that made it.

**The save is not atomic, and it clears the queue either way.** No transaction spans resources, so
a failure part-way leaves earlier operations applied. The queue is emptied regardless, so a blind
retry cannot re-run what already landed; re-stage from `IdentitySaveException.failures`, guided by
each `outcome`. Only an abort puts work back on the queue.

**Membership changes need permissions you may not hold.** They fail at save with an error per
operation, which is inherent to a deferred unit of work — there is nothing to check at staging
time because nothing has been sent.

**The principal types are not mutually exclusive to the compiler.** `SiteUser` and `SiteGroup`
extend `Principal`, and every member of all three is optional, so each still satisfies the
others structurally: a `SiteGroup` passes as a `UserRef`. They are distinct classes at runtime —
an `instanceof` check tells them apart — but nothing stops the wrong one being handed over in
the first place.

**An absent id is not an error.** A record carrying no id materializes into a principal with
`Id` undefined, deliberately: a directory search answers with someone who has never visited the
site, and such a hit has no site-user id until `users.ensure(loginName)` provisions one. That is
why `users.search()` results can be id-less, and why an id is worth checking before you use one
as a key.

**`siteUsers` is what the storage provider serves, not "people".** It may include directory
security groups (`PrincipalType` 4) beside people (1), every row typed `SiteUser`. Filter when you
mean people — `.where((u) => u.PrincipalType.eq(1))`.

**Two seams, one domain.** The principal sets read through the `DbContext`'s storage provider —
`IStorageProvider`'s provider sources, the same reads a person navigation's `.include()`
issues. `me`, `ensure`, directory search, membership, roles and permissions go through
`IIdentityProvider`, which arrives with `initSpeelIdentity`, not the context. That is why
`ensure` is `identity.users.ensure` and not a method on the set. A group's members are the
exception that proves it: they read through the context (`siteGroupMembers`), so a custom
`IIdentityProvider` no longer implements a members read — only `getUserGroupsAsync`.

**Item-level permissions live here, whole.** Core has no permission surface: the entity
members (`RoleAssignments`, `HasUniqueRoleAssignments`) arrive via this package's module
augmentation, the snapshot loads through `IdentityDbContext`'s registered expand, and every
write stages on `identity.permissions`. See [permissions](permissions.md).
