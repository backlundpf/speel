# Project tracker 4b: the customer portal — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A read-only Customer Portal web part that shows a customer their projects, built from display components shared with the team app, and that never reads an internal-only list.

**Architecture:** First a test harness that behaves like a customer (refuses internal lists, returns only one customer's folder). Then behaviour-preserving extractions of the team app's display pieces into `src/app/shared/`, each proven by the team suites staying green. Then the portal web part composes those pieces in `src/portal/`. Finally 4a's provisioning moves the customer page grant from the team page to the portal page.

**Tech Stack:** SPFx 1.22, React 17, Fluent v8, `@speel/core`/`@speel/react`/`@speel/identity`, Playwright (`unit`, `layout`, `app` projects; `e2e` live).

**Spec:** `docs/superpowers/specs/2026-12-15-tracker-customer-portal-design.md` (predecessor: `docs/superpowers/specs/2026-12-15-tracker-customer-access-design.md`)

## Global Constraints

- Branch `feat/tracker-customer-portal`, stacked on `feat/tracker-access` (PR #151). No `packages/` change is expected; if one becomes necessary, it needs a changeset (never `major`) and a ledgered ruling.
- Public repo: no real customer/org/tenant names. Fixture customers: Contoso, Fabrikam.
- The team app's behaviour does not change: every existing `unit`/`layout`/`app` spec passes without edits to its assertions (moved imports and fixture additions are fine).
- Portal: Fluent only, NOT wrapped in `withShowcase`, no `data-feature` registry entries; no `useCaching`; view ids `portal-projects`, `portal-tasks`.
- The portal reads only: Projects, Programs, Tasks, Milestones, ProjectStatuses, ProjectArtifacts, Customers, Tags, identity's lists, people. Never Risks, Mitigations, TaskComments, MonthlyReports, ReportProjects.
- The portal lists only projects with a Customer; statuses only `Submitted`/`Locked`.
- Pages: `TEAM_PAGE = "ProjectDashboard.aspx"`, `PORTAL_PAGE = "CustomerPortal.aspx"`.
- Do NOT start the SPFx serve or run live tests; the owner deploys the `.sppkg` and creates the page later.
- Stage files by name; commit trailers: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01NBfPDb2ZXEZudjYKsrLnCG`.

## Review Focus

1. A refused read inside the portal (any internal list) — the harness's refusal log must stay empty across every portal tab, including after opening a task and a file.
2. A team member opening the portal sees every customer's projects but still no internal project, risk, comment or draft.
3. An extraction that silently changes the team app: a dropped column, action, empty state or ARIA name.
4. A deep link to a team-only place in the portal URL (`tab=risks`, `view=reports`) falls back to the projects list rather than rendering or erroring.
5. A project whose statuses are all drafts shows "No status yet" in the portal, not a draft's RAG.

---

### Task 1: a customer-acting test harness

**Files:**

- Modify: `samples/spfx-sample/tests/app/appFixture.tsx` (and its fake-provider wiring) — add `?portal=1`
- Create: `samples/spfx-sample/tests/app/portalHarness.spec.ts`

**Interfaces:**

- Produces: fixture mode `?portal=1` mounting `CustomerPortalApp` (stubbed as an empty component until Task 6 if needed); seeds Contoso (set up, group 60) with "Contoso portal site" (tasks, milestones, a file in `customer-1/Specs`, statuses: one `Locked`, one `Submitted`, one `Draft`), a risk and a task comment on it; an internal project; a Fabrikam project in `customer-2`. A provider wrapper `asCustomer(provider, { folder: "customer-1", refused: [...] })` that throws SharePoint's no-access error (status 404, "List '<title>' does not exist…") for refused lists and filters item reads of customer-visible lists to rows whose folder is under `customer-1` (Customers: only Contoso's row). `window.__refused: string[]` logs every refused attempt.

- [ ] **Step 1: failing spec** `portalHarness.spec.ts`: on `?portal=1`, `window.__refused` starts empty; a page-evaluated read of Risks rejects and logs `"Risks"`; a read of Projects returns only "Contoso portal site".
- [ ] **Step 2:** run `npx playwright test --project=app tests/app/portalHarness.spec.ts` — FAIL.
- [ ] **Step 3:** implement the wrapper and mode.
- [ ] **Step 4:** PASS; the full `app` project still green.
- [ ] **Step 5: commit** `test(tracker): a fixture that reads as a customer`.

### Task 2: shared projects table + workspace header

**Files:**

- Create: `samples/spfx-sample/src/app/shared/ProjectsTable.tsx`, `samples/spfx-sample/src/app/shared/WorkspaceHeader.tsx`
- Modify: `src/app/projects/ProjectsScreen.tsx`, `src/app/workspace/ProjectWorkspace.tsx`

**Interfaces:**

- Produces: `ProjectsTable({ projects, statusesByProject, viewsId, extraColumns?, toolbar?, rowActions?, onOpen })` — the team passes `viewsId: "pj"` (unchanged), its month-status column as `extraColumns`, New project as `toolbar`. `WorkspaceHeader({ project, health, actions? })` — title, status pill, health, facts, Copy link; the team passes Edit + More(Delete) as `actions`.

- [ ] **Step 1:** run the team suites touching projects/workspace (`npx playwright test --project=app tests/app/projects*.spec.ts tests/app/workspace*.spec.ts` or the files that exist) — record the green baseline in the ledger.
- [ ] **Step 2:** extract; team screens compose the shared components.
- [ ] **Step 3:** the same suites + full `app` + `layout` pass unchanged; `npm run build:check`.
- [ ] **Step 4: commit** `refactor(tracker): share the projects table and workspace header`.

### Task 3: shared Overview cards

**Files:** Create `src/app/shared/overview/` (cards: About, Details, Progress, NextMilestones, LatestStatus, Team); modify `src/app/workspace/OverviewTab.tsx` (keeps its risks card and data loading).

**Interfaces:** each card takes data props only; the team OverviewTab still loads tasks/milestones/risks and passes them. Produces `OverviewCards({ project, tasks, milestones, latestStatus, extra? })` where `extra` is the team's risks card.

- [ ] Baseline → extract → team suites unchanged + build:check → commit `refactor(tracker): share the overview cards`.

### Task 4: shared milestones, task list, task board, task view

**Files:** Create `src/app/shared/MilestonesTable.tsx`, `src/app/shared/tasks/TaskListView.tsx`, `src/app/shared/tasks/TaskBoardView.tsx`, `src/app/shared/tasks/TaskView.tsx`; modify `MilestonesTab.tsx`, `tasks/TaskList.tsx`, `tasks/TaskBoard.tsx`, `tasks/TaskDetailPanel.tsx`.

**Interfaces:** `TaskBoardView({ tasks, onMove? })` — without `onMove` no card is draggable and no drag affordance or instructions render. `TaskView({ task })` — read-only fields; `TaskDetailPanel` adds comments and Edit. Tables take `rowActions?`/`toolbar?` slots; `TaskListView` takes `viewsId`.

- [ ] Baseline → extract → team suites (board drag specs included) unchanged + build:check → commit `refactor(tracker): share milestones and task views`.

### Task 5: shared files table + status history

**Files:** Create `src/app/shared/FilesTable.tsx`, `src/app/shared/StatusHistory.tsx`; modify `FilesTab.tsx`, `StatusTab.tsx` / `status/PastMonths.tsx` as needed.

**Interfaces:** `FilesTable({ files, customerId?, rowActions?, toolbar? })` — folder shown via 4a's `relativeToCustomer`; file name opens the file's SharePoint URL. `StatusHistory({ statuses })` — renders only `Submitted`/`Locked`, newest first; empty → "No status yet". The team StatusTab keeps this month's form and its MonthlyReports-based logic.

- [ ] Baseline → extract → team suites unchanged + build:check → commit `refactor(tracker): share the files table and status history`.

### Task 6: the portal web part and app

**Files:**

- Create: `samples/spfx-sample/src/webparts/customerPortal/CustomerPortalWebPart.ts`, `CustomerPortalWebPart.manifest.json` (new GUID `id`, alias `CustomerPortalWebPart`, title "Customer Portal"), loc strings if the other web parts use them; `src/portal/CustomerPortalApp.tsx`, `src/portal/PortalProjects.tsx`, `src/portal/PortalWorkspace.tsx`, `src/portal/tabs/*.tsx`, `src/portal/route.ts`
- Modify: `samples/spfx-sample/config/config.json` (bundle entry), `tests/app/appFixture.tsx` (`?portal=1` renders the real app)

**Interfaces:**

- Consumes: Tasks 1–5.
- Web part: `initSpeelDbContext(ProjectDashboardContext, b => b.useSharePoint(this.context))` (no caching), `initSpeelIdentity` as the team web part does, `applyThemeTokens`/`fillColumn` like the team web part, renders `CustomerPortalApp` inside `AppHost` (Fluent) + `SpeelProvider`. No `withShowcase`.
- Route: views `projects` and `project` with tabs `overview|milestones|tasks|files|status`; anything else → projects list. Reuse `route.ts`/`useAppRoute` helpers where they fit; otherwise a small portal route module.
- Queries: Projects with `CustomerId` not null; tasks/milestones/statuses/files by project id; statuses filtered to `Submitted`/`Locked`.

- [ ] **Step 1: failing specs** `tests/app/portal.spec.ts` on `?portal=1`: the list shows "Contoso portal site" only (no internal, no Fabrikam); opening it shows exactly the tabs Overview, Milestones, Tasks, Files, Status; each tab renders its seeded data; the Status tab shows the Locked and Submitted statuses and not the Draft; health shows the newest submitted RAG; `?portal=1&tab=risks` and `&view=reports` land on the projects list; after visiting every tab, opening a task and the file row, `window.__refused` is `[]`; no button named /New|Edit|Delete|Upload|Add/ exists anywhere; the board has no draggable cards; a project with only a draft status shows "No status yet".
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS; full `unit`/`layout`/`app` green; `npm run build:check` (the new bundle builds).
- [ ] **Step 5: layout spec** `tests/layout/portal*.spec.ts` (or the layout project's conventions): the portal workspace at 1280 and at a narrow width — no horizontal overflow of the frame, tabs reachable. PASS.
- [ ] **Step 6: commit** `feat(tracker): the customer portal web part`.

### Task 7: 4a provisioning — portal page in, team page out

**Files:** Modify `src/app/access/accessModel.ts` (`TEAM_PAGE`, `PORTAL_PAGE`; remove `APP_PAGE`), `src/app/access/customerAccess.ts` (targets: portal page = web grants + Read for every set-up customer group; team page = `{ inherits: true }`; a missing portal page is a reported problem), the fixture's Site Pages rows (both pages), `tests/app/customerAccess.spec.ts`, `tests/customerAccess.spec.ts` (live: probe portal page view = true, team page view = false — written, not run).

- [ ] **Step 1: failing tests:** setup grants the customer group Read on CustomerPortal.aspx and leaves ProjectDashboard.aspx inheriting; a team page with unique permissions holding a customer group is reported as drift and reset; no portal page → problem "The customer portal page (CustomerPortal.aspx) is missing from Site Pages."; second setup stages nothing.
- [ ] **Step 2–4:** FAIL → implement → PASS (`--project=app`), build:check.
- [ ] **Step 5: commit** `feat(tracker): customers read the portal page, not the team page`.

### Task 8: gates and owner hand-off notes

- [ ] Root `npm run verify` (exit 0), `npm run format:check` (only `.auth/*.json` may warn), sample `npx playwright test --project=unit --project=layout --project=app`, `npm run build:check`, and `npm run package` (or the sample's package script) producing the `.sppkg` — record its path and the new web part's manifest id in the ledger for the owner.
- [ ] Add the portal page to the e2e env pages map (`tests/helpers/env.ts`: `portal: "CustomerPortal.aspx"`) so live specs can open it once it exists; add a live smoke `tests/portalSmoke.spec.ts` (allowlisted by the `smoke` pattern) that opens the portal page and sees the projects heading — written, not run.
