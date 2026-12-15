# Project tracker 4b: the customer portal — design

Parent spec: `2026-12-08-project-tracker-app-design.md` ("Users and access", "Screens").
Builds on 4a (`2026-12-15-tracker-customer-access-design.md`, PR #151): this branch is stacked
on `feat/tracker-access`.

## Intent

Customer users get their own web part — a read-only **Customer Portal** — instead of a
customer mode inside the team app. The owner's call (2026-12-15): the roles are team, report
managers and customers; report managers stay inside the team web part (finalise/reopen is
already gated there by the Report Managers group); customers get a new web part on its own
page. Common components are shared between the two web parts where it makes sense.

A separate page is also a second wall: customer groups get Read on the portal page and lose
it on the team page, so a customer cannot open the team app at all, and SharePoint's
item/folder permissions (4a) remain what keeps the data away.

## Goals

- A `CustomerPortal` web part on `CustomerPortal.aspx`: the customer's projects (only theirs —
  SharePoint returns nothing else), and per project a read-only workspace with **Overview**
  (no risks), **Milestones**, **Tasks** (list and board, no comments, no drag), **Files**
  (open/download), **Status** (submitted and locked statuses, newest first; no form).
- No code path in the portal reads an internal-only list (Risks, Mitigations, TaskComments,
  MonthlyReports, ReportProjects). Proven offline by a fake provider that refuses those lists
  the way SharePoint does for a user without access.
- The display pieces both web parts need are extracted into shared, action-free components;
  the team tabs wrap them with their actions; the team app's behaviour does not change.
- 4a's provisioning moves the customer Read from the team page to the portal page.

## Non-goals

- Any change for Visitors (they keep using the team web part as today).
- The read-only Team tab and Admin's customer-member editor (moved after 4b — owner agreed).
- My Work (4c).
- Editing anything from the portal, comments from customers, notifications.

## Anti-goals

- A customer path that depends on remembering an "if customer" check inside team code.
  The portal composes shared pieces; it never renders a team tab with a flag.
- Changing what the team app shows or does (its offline suites stay green unchanged, apart
  from moved imports).
- Real customer/org names anywhere (public repo).

## Constraints

- Same repo rules as 4a (changesets only if `packages/` changes — none expected; four-H2 docs
  rule applies only to package docs).
- The portal reuses `ProjectDashboardContext` (same model), **without** `useCaching`: the
  cache's change-feed sync has not been proven for a user who can read only some folders, and
  the portal's data is small.
- **Fluent only, no showcase.** The shadcn skin is reachable only through the showcase layer,
  which is a demo overlay that does not belong on a customer-facing page; the portal is not
  wrapped in `withShowcase` and has no `data-feature` registry entries.
- A new web part needs the solution package redeployed to the app catalog and the page
  created: **the owner deploys the `.sppkg` and creates `CustomerPortal.aspx`** when the
  branch is ready (owner, 2026-12-15). Until then live checks of the portal page wait.
- The test tenant has no customer account (4a): the portal is proven offline; production
  test plan covers a real customer.

## Approaches

1. **Extract the display pieces (chosen).** Tables, cards, badges, the board and the status
   history move into shared components with no actions and no internal reads; the team tabs
   wrap them with actions; the portal's tabs use them bare. Costs a refactor of the team tabs
   now; neither web part carries the other's concerns.
2. One app with an audience flag — cheapest, but customer safety would rest on every future
   team-app change remembering the check. Rejected.
3. A separate, simple portal duplicating display code — against "reuse where it makes
   sense". Rejected.

## Design

### Structure

- `src/app/shared/` (existing) gains the extracted pieces. Each takes data + optional slots
  (e.g. an `actions` column or a `renderActions(row)`), never a context of its own:
  - **Projects table** (columns, health badge, search, views) with a slot for extra columns
    — team ProjectsScreen adds its "<Mon> status" column (who owes this month's status,
    which needs MonthlyReports), New project and row actions.
  - **Workspace header**: title, status pill, health, facts, Copy link — the team header adds
    Edit and the More menu's Delete.
  - **Overview** cards: about, details, progress, next milestones, latest status, team (owner
    and reviewers — Project fields, which customers can read) — team Overview adds the risks
    card.
  - **Milestones table**, **task list** and **task board** (board takes `onMove?`; absent =
    no drag), **task view** (a task's fields, read-only; team TaskDetailPanel adds comments
    and edit).
  - **Files table** (name, folder relative to the customer folder, type, modified, open
    link) — team adds upload/edit/delete.
  - **Status history** (a project's statuses as read-only cards/rows) — team StatusTab adds
    this month's form.
- `src/webparts/customerPortal/` — `CustomerPortalWebPart.ts` + manifest + an entry in
  `config/config.json`; builds the context (`useSharePoint`, no caching) and identity (for
  views/settings), renders `CustomerPortalApp` inside the same `AppHost`/`SpeelProvider`
  wiring the team app uses.
- `src/portal/` — the portal's own screens: `PortalApp` (frame, route), `PortalProjects`,
  `PortalWorkspace` (tab strip: Overview, Milestones, Tasks, Files, Status) and its tabs, each
  composing shared pieces with portal-safe queries.

### Data rules (portal)

- Queries only: Projects, Programs, Tasks, Milestones, ProjectStatuses, ProjectArtifacts,
  Customers, Tags, the identity lists (shared views, user settings), people.
- **Health** already comes from statuses alone (`healthView` in `status/reportedHealth.ts`:
  the newest Submitted/Locked RAG, else schedule health); the portal reuses it unchanged.
  What reads MonthlyReports (`useOpenMonths`) is the team's month-status column and the
  Status tab's form/past-months logic: the portal has neither — its Status tab lists the
  project's submitted and locked statuses directly.
- **Only customer projects:** the portal lists projects that have a Customer (a client-side
  filter on top of SharePoint's, like the State filter on statuses). A customer sees only
  theirs because SharePoint returns only theirs; a team member opening the portal sees every
  customer's projects, which is a fair preview.
- **Table views:** the portal's tables use their own view ids (`portal-projects`,
  `portal-tasks`), so team views never appear to customers. Customers save personal views
  (they have Contribute on user settings); shared portal views are published by team members
  from the portal page.
- Statuses: only `Submitted`/`Locked` are shown (drafts are unreadable anyway, but the portal
  filters by State so a mis-permissioned draft is still not shown).
- Files: relative folder display reuses 4a's `relativeToCustomer`.
- Errors: a refused read shows the app's normal error state for that section, never a crash.

### Routing

The portal reuses the app's URL-state helpers (`route.ts` / `useAppRoute`) with its own view
set: `projects` and `project/<id>/<tab>`. Unknown views or the team's tabs (`risks`) fall back
to the projects list.

### 4a changes

- `APP_PAGE` becomes two constants: `TEAM_PAGE = "ProjectDashboard.aspx"` and
  `PORTAL_PAGE = "CustomerPortal.aspx"`. Desired state: the portal page = web grants + Read
  for every set-up customer group (what 4a did for the team page); the team page = **inherits**
  (4a left it with unique permissions on the test site; setup resets it, which removes any
  customer group from it). A missing portal page is a reported problem, as in 4a.
- The live spec probes the portal page (view) and the team page (no view).

### Verification

- **Offline (app project):** a portal fixture (`?portal=1`, Contoso set up, a customer
  project with tasks, milestones, a file, a Submitted and a Locked status, a draft, a risk,
  comments; plus an internal project and a Fabrikam project) whose fake provider **acts as a
  Contoso customer**: it refuses Risks, Mitigations, TaskComments, MonthlyReports and
  ReportProjects (throws as SharePoint does for no access) and returns only rows under
  `customer-1` folders (plus the Customer row, Tags and identity lists). Specs assert the
  internal and Fabrikam projects are absent. Specs: every portal tab
  renders; no request reaches a refused list (assert the fake's refusal log is empty); no
  edit control exists (no buttons named New/Edit/Delete/Upload, board has no drag handles);
  drafts not shown; health from statuses; skins both render.
- The team app's existing suites pass unchanged (the extraction is behaviour-preserving).
- Layout specs: the portal workspace at 1280 and narrow.
- **Live (after the owner deploys and creates the page):** the portal page loads for the
  owner account with data; 4a's live spec, updated for the two pages; the full e2e suite once.

## Calls I made (owner to check)

- Portal without the browser cache.
- Portal in Fluent only, without the showcase layer.
- Health reuses `healthView`; the month-status column stays team-only.
- The portal lists only projects with a Customer; a team member sees all customers' projects.
- Portal tables keep their own saved views, apart from the team's.
- Overview includes Latest status and Team (owner, reviewers); the header keeps Copy link.
- The team page goes back to inheriting its permissions.
- Files open via their SharePoint link (customers have Read on the file) — no in-portal viewer.

## Left to the builder

Exact component boundaries inside each tab, prop names, the portal's empty-state wording,
and layout details within the existing app styles.
