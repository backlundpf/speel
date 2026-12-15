# Project tracker: where it stands and what comes next

Pinned 2026-12-15, at the demo release. Parent spec:
`2026-12-08-project-tracker-app-design.md`. Read this before starting any of the work below;
each item still goes through its own brainstorm → spec → plan.

## Where it stands

Merged to main:

- Stages 1–3: the app shell, Projects portfolio, project workspace (Overview, Tasks, Milestones,
  Risks, Files, Status), the risk register, monthly status and reporting (finalise, reopen,
  print).
- 2b: `@speel/react` polish.
- 4a, customer access (#151): a group and `customer-<id>` folders per customer, placement of
  everything under a customer project in those folders, drafts team-only, Admin's Customer
  access section (set up, check, repair). Spec `2026-12-15-tracker-customer-access-design.md`.
- 4b, the Customer Portal (#152): a separate read-only web part on `CustomerPortal.aspx`, built
  from display components shared with the team app. Spec
  `2026-12-15-tracker-customer-portal-design.md`.

Deploying to a fresh site, the acceptance test with real accounts, and a demo script:
`samples/spfx-sample/DEPLOY.md`.

## Next: Organizations instead of Customers

**Decision (owner, 2026-12-15):** replace the Customers list with a more general
**Organizations** list, so access is assigned by organization **role** — Customer, Team,
Viewer, and possibly more — rather than by being a customer. Pinned here; not designed yet.

What it would change, and the questions its design must answer:

- **Roles and what each sees.** Today the roles are implicit: the site's Members group is the
  team, Visitors read everything, a customer group reads its own folders through the portal.
  With roles on organizations: does a Team organization replace (or feed) the Members group?
  Is Viewer today's Visitors, or narrower? Which web part does each role use — team app,
  portal, or a read-only team app?
- **Access per role.** 4a's desired-state builders (`src/app/access/accessModel.ts`) compute a
  customer's grants; they would compute grants per role instead. Folder naming
  (`customer-<id>`) and the group naming and marker (`<Title> (customer)`,
  "(customer #<id>)" in the description) would follow.
- **Moving existing data.** A migration from Customers to Organizations (role Customer), and
  how existing groups and folders are kept or renamed, so a live site upgrades without losing
  access.
- **Projects.** `Project.Customer` becomes a link to an organization; can a project involve
  more than one organization (a customer and a partner)?

### Waiting on Organizations

Both were designed in conversation (2026-12-15) and pinned because Organizations changes who
they are about:

- **Team tab** (team app, read-only): the project's owner and reviewers, everyone assigned a
  task with their open-task count, and, for a project with an outside organization, that
  organization's group members with a note that site owners manage them on Admin. A failed read
  of the group shows a message in that part only. Customers do not get it (the portal's
  Overview already shows the owner and reviewers).
- **Member editor** — **on Admin, for site owners** (owner's decision): per set-up
  organization, a **Members** button opens a panel listing the group's people (Remove each) and
  a people picker (directory search, guests included) to add; changes apply together on Save.
  A search that finds no one says the person must first be invited to the tenant as a guest,
  which happens outside the app. `@speel/identity` already has `groups.members`,
  `addMember`/`removeMember` (staged, applied by `identity.saveChangesAsync()`); the Admin web
  part needs the Graph people search the team app uses.
- Live facts to confirm when this is built: that the team (Full Control on the site) can read
  and change a customer group's membership — if not, setup must open the group's membership
  view, a small `@speel/identity` addition; and that a group created by setup lists its
  members to the team.

## Then

- **4c, My Work** (parent spec "Screens"): the team's home — my overdue and due-soon tasks,
  mitigations I own, statuses I owe this month. Hidden from customers (the portal never has
  it).
- **Stage 5**: project templates, user preferences (default landing screen, board or list),
  caching polish.

## Open items from 4a/4b

- **Production acceptance** (`DEPLOY.md` §5) is the only proof with real customer accounts: the
  test tenant has a single owner account, so customer access was proven there from the customer
  group's own permissions. Specifically unproven: a guest loading the package's scripts (the
  app catalog or CDN), people fields and site users readable by a customer, a customer saving
  their own table views, and whether a draft status is ever visible in the moment between its
  creation and its permissions being made team-only.
- Quick Submit / Back to draft clicks can run overlapping permission syncs on a customer
  status; the last one wins, so it heals itself, but the order is not guaranteed.
- The live e2e suite, run in parallel, can fail status, reports, surfaces and modal-sizing specs
  under load (they share this month's statuses); all pass run serially (`--workers=1`).
- The demo seed is a console command (`window.pd.seed()` on the Admin page) that must run
  again after customer access is set up; a "Load sample data" button on Admin would make a
  fresh site easier.
- To check: whether `@speel/core`'s `FakeStorageProvider` fills person fields on `expand` and
  sets `FileDirRef` on uploads the way SharePoint does (noticed while building the sample's
  harness; not confirmed against the current fake).

## speel issues raised by the tracker

- #142 a field's `defaultValue` is recorded in the model but never applied.
- #153 `showForm` opened in edit mode returns to view on Cancel instead of closing.
- #154 shadcn skin: a side panel's title sits under SharePoint's top bar.
