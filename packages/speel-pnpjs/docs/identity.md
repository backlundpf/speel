# SharePoint identity

## What & when

`@speel/identity` asks who the user is, what they may do, and changes who can — in words no
platform owns. This page is the SharePoint half: the provider behind `useSharePointIdentity`, and
the names, resources and rules that exist only on SharePoint. Read
[identity](../../speel-identity/docs/identity.md) and
[permissions](../../speel-identity/docs/permissions.md) first; reach for this page when you need a
SharePoint permission by name, a web, a list or a folder no entity type is mapped to, or when a
grant or a comparison trips over "Limited Access".

## Canonical example

Ask SharePoint's own questions, then bring one list's permissions to what they should be:

```ts
import {
  diffSecurable,
  applySecurable,
  initSpeelIdentity,
  planOperations,
  type DesiredPermissions,
} from "@speel/identity";
import { list, SYSTEM_ROLES, useSharePointIdentity } from "@speel/pnpjs";

const identity = initSpeelIdentity(db, (b) =>
  b
    .useProvider(useSharePointIdentity(this.context))
    .addPolicy("ManageArchive", (p) =>
      p.requirePermission("manageLists").on(list("Archive")),
    ),
);

if (await identity.authorization.authorize("ManageArchive")) {
  showArchiveTools();
}

const auditors = await identity.groups.getByName("Internal Auditors");
if (!auditors) throw new Error("Create the Internal Auditors group first.");

const archive = list("Archive");
const options = { ignoreRoles: SYSTEM_ROLES };
const desired: DesiredPermissions = {
  inherits: false,
  assignments: [{ member: auditors, roles: ["Read"] }],
};
const actual = await identity.permissions.for(archive).securable();
if (diffSecurable(actual, desired, options).status === "drift") {
  const plan = planOperations(actual, desired, options);
  const result = await applySecurable(identity, archive, plan);
  if (!result.ok) console.warn(result.message, result.failures);
}
```

## Capabilities

### Wiring

`useSharePointIdentity(this.context)` builds the provider from the SPFx context. Pass an options
object instead to point it at another web (`webUrl`), hand it a configured SPFI (`spInstance`), or
add a directory search (`graph`, below). `@speel/identity` is an **optional peer**: this package
imports only its types, so an app that never asks who the user is does not install it.

### Webs, lists and items

`web()`, `list(title)` and `itemIn(listTitle, id)` name a resource by where it lives. Use them
where no entity type is mapped; otherwise pass the type or the entity, as identity's own pages do.
`web()` is identity's `root()` under SharePoint's name. A folder is an item too:

```ts
const id = await ctx.projects.getFolderIdAsync("2026/Q3"); // null when there is no such folder
if (id !== null) {
  identity.permissions
    .for(itemIn("Projects", id))
    .breakInheritance()
    .grant("Internal Auditors", "Read");
}
```

They return the same resolved form the provider receives, so a test can pass them straight to the
seed methods of `FakeIdentityProvider`.

### Permission names

Importing this package adds SharePoint's permission names to identity's `PermissionKind`,
camelCased from Microsoft's own list so they can be looked up there: `viewListItems`,
`approveItems`, `manageLists`, `manageWeb`, and thirty more. Identity's five neutral names work
too, and each is one of SharePoint's:

| Neutral             | SharePoint                  |
| ------------------- | --------------------------- |
| `read`              | `viewListItems`             |
| `create`            | `addListItems`              |
| `update`            | `editListItems`             |
| `delete`            | `deleteListItems`           |
| `managePermissions` | the same name on both sides |

`effectivePermissions()` holds both names of a pair. At the web the neutral names answer for the
web's own permissions, which a list with unique permissions does not follow. The 64-bit mask stays
inside the provider, for asking and for `roles.create`, `clone` and `update` alike.

### Role kinds and associated groups

A built-in permission level carries a `Kind` that does not change with the site's language:
`administrator` is Full Control, `editor` Edit, `contributor` Contribute, `reader` Read,
`webDesigner` Design and `guest` Limited Access. SharePoint's rarer levels have kinds too, and one
this package does not recognise gets `other`, so identity never edits or deletes it by mistake. A
level of your own has none.

`groups.associated()` returns `owners`, `members` and `visitors`, each a `SiteGroup` or `null`.

### Reading role assignments

`.expand((x) => x.RoleAssignments)` loads role assignments in the entity query's own request, and
`permissions.for(x).securable()` in one of its own. Both return the same `{ member, roles }`
shape. An app that reads the raw payload itself — a PnPjs call through `getSPFI`, say — converts
it with `toSecurable(record)`:

```ts
const raw = await getSPFI(ctx)
  .web.lists.getByTitle("Archive")
  .select(
    "HasUniqueRoleAssignments",
    "RoleAssignments/Member",
    "RoleAssignments/RoleDefinitionBindings",
  )
  .expand("RoleAssignments/Member", "RoleAssignments/RoleDefinitionBindings")();
const { RoleAssignments, HasUniqueRoleAssignments } = toSecurable({ ...raw });
```

Read all three paths. If any holder came back without role names, `RoleAssignments` stays
`undefined`, as `HasUniqueRoleAssignments` does when it was not selected, and `diffSecurable` and
`planOperations` throw rather than judge a resource they saw only part of.

`securable()`, `assignments()` and `hasPermission` bypass the browser's HTTP cache, because
changing permissions does not change an item's ETag and a cached answer would be the state from
before the change. The entity expand is an ordinary list read, so re-read with `securable()` when
you have just changed something.

### Roles SharePoint manages itself

SharePoint assigns some permission levels on its own. The one you will meet is **Limited Access**:
share an item with someone, and SharePoint gives them Limited Access on the list and the web above
it, so they can get through to the item. **Web-Only Limited Access** is a variant that SharePoint
assigns at the web. `System.LimitedView` and `System.LimitedEdit` are the same kind of thing.
Speel gives them no special treatment, which means:

- **Reads include them.** They appear in an assignment's `roles` beside the ones people granted.
- **Limited Access can be granted.** Speel sends that grant like any other and SharePoint accepts
  it on an item, so nothing stops an app from making it by mistake.
- **They outlast what caused them.** Deleting the shared item leaves Limited Access on the list and
  the web. For a group, it goes when the group is deleted.
- **A comparison has to skip them.** Pass `{ ignoreRoles: SYSTEM_ROLES }` to `diffSecurable` and
  `planOperations`. Without it nearly every web and list would show drift, and the plan would
  revoke Limited Access, which can cut people off from the items below.

### Request batching

A save goes out as SharePoint `$batch` requests of up to 100 operations, one after another and in
order. There is nothing to tune. PnPjs sends a request again, up to three times in all, when its
answer does not arrive or SharePoint is busy. A repeat leaves permissions and groups as they should
be, though removing a group member can then be reported as `failed` when it worked. Only when every
send is lost are the operations `unknown`, since SharePoint may have applied them. The provider then
sends nothing more: if the lost request held a break, a later grant would land on the parent. An
aborted save stops before its next request. What to do with each outcome is on
[identity's page](../../speel-identity/docs/identity.md).

### After a break

Breaking inheritance without copying makes SharePoint give the caller Full Control, so nobody is
locked out midway. `applySecurables` finds that role by its kind and revokes it once the grants
have landed, unless the plan grants it to the caller. A plain `breakInheritance({ copyExisting:
false })` leaves it in place. Either way, breaking an item leaves the caller Limited Access on the
list above it.

On a list, `resetDescendants` works only when the list was inheriting until then. On one that already
has permissions of its own, SharePoint accepts the break and leaves its items as they are.

### People search

`identity.users.search` asks SharePoint's people picker, which misses reordered or partial names.
Give `useSharePointIdentity` a `graph` source and it also asks Microsoft Graph (Entra ID users):
every typed word must start a word of the person's name, in any order — "John Smith", "Smith,
John", "Smi Jo" — and a single word may also start their login or email. Picker hits keep their
ranking first; Graph hits it missed follow, de-duplicated by login. `graph` is any function that
performs a Graph GET and returns the JSON body, so SPFx's `MSGraphClientV3` adapts in one line:

```ts
const client = await this.context.msGraphClientFactory.getClient("3");
useSharePointIdentity({
  spfxContext: this.context,
  graph: ({ path, query, headers }) =>
    client.api(path).headers(headers).query(query).get(),
});
```

It needs delegated **`User.ReadBasic.All`**: request it in `config/package-solution.json`
(`"webApiPermissionRequests": [{ "resource": "Microsoft Graph", "scope": "User.ReadBasic.All" }]`)
and have a tenant admin approve it under API access in the SharePoint admin center. Until then the
Graph call fails and search quietly falls back to the picker.

## Boundaries & gotchas

- **SharePoint's names need this package in the compilation.** They are type augmentation, so a
  file that uses `"manageLists"` compiles once anything in the project imports `@speel/pnpjs`.

- **`SYSTEM_ROLES` holds the English names.** Permission levels are named in the site's language.
  On another one, add the local names: `[...SYSTEM_ROLES, ...names]`. Limited Access is the `Name`
  of `await identity.roles.getByKind("guest")`. Take the others from what
  `await identity.permissions.for(web()).assignments()` reports: `System.LimitedView` and
  `System.LimitedEdit` share the kind `system`, so a kind cannot tell them apart, and not every
  site has a Web-Only Limited Access.

- **Address a list one way within a save.** An entity type bound to its list by id and
  `list(title)` for that same list are ordered separately, so a grant through one can go out
  before the break through the other.

- **With the fake, `create` and `addListItems` are unrelated.** SharePoint grants both from one
  permission; `FakeIdentityProvider` knows only names. Seed the one the code asks for.

- **A site id is not a directory id.** `users.search` can return someone who has never visited the
  site and so has no `Id`. Grants need one: call `users.ensure(loginName)` first.

- **`siteUsers` is not just people.** SharePoint lists claims security groups such as "Everyone
  except external users" there too, with `PrincipalType` 4. Keys, columns and `PrincipalType` are
  on [principals.md](principals.md).

- **`order` on a new permission level defaults to 0**, and SharePoint's built-in levels sit well
  above that, so a level created or cloned without one sorts ahead of them.

- **Permission levels belong to the web**, and deleting one drops every assignment that names it.
