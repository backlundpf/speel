# Project tracker 4a: customer access — design

Parent spec: `2026-12-08-project-tracker-app-design.md` ("Users and access", Delivery stage 4).
Stage 4 is split three ways: **4a customer access** (this document), 4b the customer experience
(hidden surfaces, read-only workspace, Team tab), 4c My Work.

## Intent

Customer users get read-only access to their own projects, **enforced by SharePoint
permissions**: a customer who opens a list URL directly still sees nothing of another customer,
of internal projects, or of internal records. 4a builds the permission layout, the Admin
screen that provisions it, record placement, and the proof. It deliberately changes nothing a
customer _sees_ in the app — that is 4b.

As in every stage, speel is the product. Where the tracker needs something speel lacks, the
addition is shaped for any speel consumer (here: folder-scoped access, a common SharePoint
partitioning pattern), never for the tracker alone.

## Goals

- A customer's projects and everything customer-visible under them live in that customer's
  folder in each customer-visible list; the customer's group has Read there and nowhere else
  in those lists.
- Internal projects and internal-only lists (Risks, Mitigations, TaskComments, MonthlyReports,
  ReportProjects) are never readable by a customer group.
- Draft statuses of a customer project are team-only; a submitted or locked status is
  readable by its customer.
- Site owners provision everything from Admin, idempotently: running it twice changes nothing
  the second time, and a drifted folder is put back.
- Proven on the test site without signing in as a customer (see Verification).

## Non-goals

- Anything a customer sees in the app (4b). After 4a a customer opening the app would see
  their data through today's screens; hiding Reports/Risks/My Work etc. is 4b.
- Moving a project between customers (customers are immutable after create — parent spec).
- A configurable team group: 4a uses the site's associated Members group. (Parent spec says
  "configurable"; deferred until someone needs it.)
- Guest/external users: customers are accounts in the organization's own tenant.
- Restricting the team: team members get **Full Control** on the site (owner's call,
  2026-12-15: "if we need to be more restrictive in the future we can revisit").

## Anti-goals

- Hiding as the security boundary. The app may hide; SharePoint must refuse.
- A provisioning step that is all-or-nothing in the UI but half-applied on the server with no
  way to see or finish it. Every step reports per customer and per securable, and re-running
  converges.
- Naming any real customer, organization or tenant (public repo).

## Constraints

- `SpeelUIAdapter` gets no new required members; no `major` changesets; every package change
  carries a changeset (`minor` for new API).
- Package docs stay within the four-H2, 100–250-line topic-page rule;
  `speel-identity/docs/permissions.md` is at 250 already.
- The test tenant has a single (owner) account. Customer access is proven by asking
  SharePoint for **another user's effective permissions**; a production test plan with real
  customer accounts is written before the full release (owner, 2026-12-15).

## Approaches

**Permission layout** (decided in the parent spec): one folder per customer in each
customer-visible list, inheritance broken once per folder, items inherit. Rejected there: unique
permissions per item (thousands of broken items, slow, drift-prone) and a list or site per
customer (multiplies schema, breaks portfolio queries).

**Hiding drafts** — considered: (1) a draft gets its own team-only permissions and inherits
again when submitted; (2) drafts live at the list root and submitting copies them into the
customer folder. (1) chosen: no id change, no copy-back on reopen. It needs Manage Permissions
for whoever submits, which the team now has (Full Control).

**Naming a folder as a securable** — considered: a new `folder(list, path)` resource in
identity vs. resolving the folder's item id in core/pnpjs and using the existing
`itemIn(list, id)`. Owner's call: folders are items in speel, so the lookup is a core/pnpjs
utility; identity gains nothing.

## Design

### Speel changes

1. **`DbSet.getFolderIdAsync(path): Promise<number | null>`** (`@speel/core`, implemented by
   `@speel/pnpjs` and the core fake provider). Returns the folder's list-item id for a
   list-relative path (same normalization and refusals as `ensureFolderAsync`); `null` when no
   folder is there. pnpjs reads `getFolderByServerRelativePath(...).listItemAllFields` selecting
   `Id`. With the id, `identity.permissions.for(itemIn(list, id))` and
   `assignments()` work unchanged. Docs: `speel-core/docs/files.md` ("Direct file and folder
   operations").
2. **`groups.create(title, { description?, owner? })`** (`@speel/identity`, provider in
   `@speel/pnpjs`, `FakeIdentityProvider`). `owner` is a `GroupRef` or user ref; the group is
   created and its owner set before `create` returns. Omitted: today's behaviour (the creator
   owns it). If the owner step fails after the group exists, `create` still returns the group
   and reports the owner failure (the group must not look uncreated — a retry would hit "name
   taken"); exact shape is the builder's, documented. Docs: `identity.md` Groups.
3. **Create forms can place the new item in a folder** (`@speel/react`): `FormRequest` (and
   the document variant) gains `folder?: string | ((entity) => string | undefined)` — create
   mode only, list-relative. The function form is resolved at submit, after the form's values
   are applied to the entity, so the folder can depend on what was entered (a project's
   Customer). A surfaced Folder (`FileDirRef`) input's value nests **below** it
   (`base/input`), so a document form can offer subfolders without letting the user escape the
   base. Edit mode ignores it.
   Docs: `forms.md` or `surfaces.md`, whichever owns `showForm`'s options.

### Model and migration (sample)

- `Customer` + `Group`: a single person-or-group field holding the customer's site group
  (allows groups). `Customer` + `FolderName` is **not** stored: the folder name is derived
  (below).
- `Project` + `Customer` (lookup to Customers, optional; empty = internal). Read-only in the
  project form's edit mode. Entity validation: when both are set, the Program's customer must
  equal the project's.
- `Programs.Customer` already exists; a program's customer is likewise read-only after create,
  and a program with a customer is created in that customer's folder.
- **Program rule (tightened):** a customer project's Program must be one of that customer's
  programs, or none; an internal project may use any program. So a customer can always read
  its project's Program.
- Programs are reference data, created on Admin's reference lists. The project form's Program
  picker does **not** offer create-in-selection (its inline create saves through speel's own
  scope with no folder, and a fourth speel change for that is not worth it).
- One migration adds both columns. Existing rows stay as they are: every existing project is
  internal and stays at the list root.

### The layout

- **Customer folder name:** `customer-<CustomerId>` — stable under renames and free of
  characters SharePoint refuses. (Call; the Files tab never shows it, see Placement.)
- **Customer-visible lists:** Projects, Programs, Tasks, Milestones, ProjectStatuses,
  ProjectArtifacts. In each, the customer folder holds: team group Full Control, site Owners
  Full Control, the customer's group Read — exactly that set (reconciled, so anything else is
  drift and removed).
- **Customer row:** unique permissions, same three assignments.
- **Tags list and identity's shared-views list:** unique permissions = what the web grants,
  plus Read for every provisioned customer group.
- **Identity's user-settings list (`Speel User Settings`):** what the web grants, plus
  Contribute for every customer group (the list's own read/write-own-items security keeps
  customers to their own rows). Verify live; a gap is a speel fix.
- **The app page** (the project page in SitePages): what the web grants, plus Read for every
  customer group.
- **Team access on the site:** Admin checks the Members group holds Full Control on the web
  and grants it if not.
- Everything is expressed as desired state and applied with identity's reconcile engine
  (`diffSecurable` → `planOperations` → one `applySecurables`), so provisioning is idempotent
  and reports drift.

### Admin: "Customer access"

A section beside Report Managers, for anyone who may manage permissions on the site (asked
with `hasPermission("managePermissions")`; with the team at Full Control, that is the team). It lists each customer with its state —
_not set up_, _set up_, _drifted_ (with the differing securables named) — and offers **Set up
access** per customer and **Set up all**. Setting up a customer: ensure its group
(`<Customer Title> (customer)`, owner = the site's Owners group; stored on `Customer.Group`),
ensure its folder in each customer-visible list (`ensureFoldersAsync`), resolve folder ids
(`getFolderIdAsync`), then reconcile the folders, the customer row, and the shared securables
(Tags, shared views, user settings, app page, team's web role) in one apply. Results are shown
per securable. Membership of a customer group is managed in SharePoint's own group settings
for now (Admin's member editor is 4b, with the Team tab).

### Placement

- **Creating a project for a customer** (ProjectsScreen) requires that customer to be set up:
  the form's `beforeSubmit` refuses a customer with no `Group` ("Set up this customer's access
  on Admin first."), and `folder: (p) => folderFor(p)` puts the project in `customer-<id>`.
- **Every record created under a customer project** — tasks, milestones, statuses
  (`startStatusAsync`), artifacts, programs with a customer — is created in that customer's
  folder, through one app helper (`folderFor(project | customer)`) and speel change 3 for
  forms. Records of internal projects stay at the root.
- **Files tab:** the Folder input and the displayed folder path are relative to the customer
  folder; the customer folder segment is never shown.
- Records already exist only at the root, and customers never change, so nothing ever moves.

### Drafts

After any save that changes a customer project's status `State` (start, save as draft,
submit, withdraw to draft), the app reconciles that status item: `Draft` → unique, team group
Full Control + Owners Full Control; `Submitted`/`Locked` → inherits. Finalise and reopen only
move between Submitted and Locked, which need no change. Known gap: a just-created draft
inherits its folder's customer Read for the moment between its add and its permission apply
(two round trips). Accepted; noted in the production test plan.

If that apply fails, the status save still stands (it already happened) and the app warns:
"Saved, but who can see it was not updated. Run Customer access on Admin to repair." Admin's
drift check covers the **status items** of every set-up customer (Draft → unique, team-only;
Submitted/Locked → inherits) and repairs them with everything else.

### Verification

- **Offline:** core/pnpjs/identity/react unit tests for the three speel changes; sample app
  tests (fake providers) for desired-state builders, Admin states, placement of every create
  path, draft reconcile on each transition, and the customer-immutable/program-match rules.
- **Live (test site), one new e2e spec:** a probe user — an existing site user (the test tenant
  has several, e.g. the people the seed assigns as owners) who is not in the site's Owners,
  Members or Visitors group and is not the signed-in account. Nobody signs in as them; the spec
  picks the first such user, or the one `SP_PROBE_LOGIN` names, and adds them to a throwaway
  test customer's group (approved by the owner, 2026-12-15). The spec provisions that customer, creates a project with a
  task, milestone, draft status, submitted status, artifact and risk, then asserts the probe's
  effective permissions (`authorization.effectivePermissions(resource, probe)`):
  view on its folder items and its customer row, Tags, shared views and the app page; **no**
  view on an internal project, another customer's folder, the draft, the risk, comments,
  reports; **no** edit anywhere. Then it submits the draft and asserts it became viewable.
  Teardown removes the probe from the group and deletes the test data.
- **Gap:** what a customer's browser actually renders is not proven live; 4b's offline tests
  cover it, and the production test plan covers it with real accounts.

### Production test plan (deliverable before the full release)

Written once 4a–4c are done: steps for the owner to run in production with a team account, a
customer account per two customers, and an unrelated account — including that customers can
load the web part's assets (SPFx bundle location) and the draft-window check.

## Calls I made (owner to check)

- Folder name `customer-<Id>`; group title `<Customer Title> (customer)`.
- Team group = the site's associated Members group, not configurable in 4a.
- Creating a project for an un-provisioned customer is refused, not auto-provisioned: one place
  provisions, so group naming, ownership and the folder set stay consistent.
- `FormRequest.folder` takes a function of the entity, for folders that depend on form input.
- A customer project's program must be that customer's or none; no create-in-selection for
  Program in the project form.
- A failed draft-permission apply warns and is repaired by Admin, which checks status items.
- On the test site, legacy customer programs at the list root are cleared by re-seeding; the
  seed creates customer programs (and a customer project) only for set-up customers, in their
  folders.
- A customer group gets Contribute on the user-settings list.
- `getFolderIdAsync` returns `null` for a missing folder rather than throwing.

## Left to the builder

The Admin section's layout, the drift report's wording, test-data naming, and how the
probe spec finds or seeds its project data.
