# Tracker styling pass (app) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the tracker sample a layout system (a frame that fills the column, a workspace
header, tabbed sections, surfaces, one rule for actions vs navigation) in both skins, app-only.

**Architecture:** One app stylesheet (`src/app/shared/styles.ts`, a CSS string rendered once
by `AppStyles`) holds every class, prefixed `pt-`, and reads only the design's twelve tokens.
The Fluent skin gets the tokens from a pure `themeTokens(theme)` bridge, applied by the web
part's `onThemeChanged` (and by the offline fixture); the shadcn skin defines them under
`.speel-shadcn`. Shared presentational pieces (`StatusPill`, `HealthBadge`, `Card`,
`PersonaName`) live in `src/app/shared/`; direct Fluent use is limited to the Speel-gaps rows
(Pivot, Persona, FontIcon, Shimmer).

**Tech Stack:** SPFx 1.22, React 17, Fluent UI v8 (`@fluentui/react`), `@speel/react`
adapter, Tailwind v4 (shadcn skin), Playwright (`unit`, `app` projects).

**Spec:** `docs/superpowers/specs/2026-12-09-tracker-styling-design.md` (parent:
`docs/superpowers/specs/2026-12-08-project-tracker-app-design.md`).

## Global Constraints

- App-only: nothing under `packages/` changes. A library need becomes a report item.
- Public repo: no real organisation, tenant or consumer names; `contoso` / `example.sharepoint.com`.
- App CSS uses only `--background --foreground --card --card-foreground --muted --muted-foreground --border --primary --ring --success --warning --danger`.
- Spacing only 4 / 8 / 12 / 16 / 24 / 32. Type: app name 16/600; title h2 24/600; card h3 16/600; lane title 14/600 with count 12; body 14/20; meta 12/16 in `--muted-foreground`. Never `opacity` for secondary text.
- No inner max-width; every `SpeelEntityTable` gets `width="100%"`; prose capped at 72ch; one breakpoint at a container width of 720px.
- Filled primary = the single main action of a view (New project, New task, New milestone, Upload file, Save). Where-am-I = underline tab. Board/List = a toggled pair.
- Cards: `--card`, 1px `--border`, radius 4, padding 16, no shadow. Lanes: `--muted`, radius 4, no border. Tables are never in a card.
- Direct Fluent only where the adapter has no primitive, each use matching a row of the parent spec's Speel gaps table.
- `src/app/` never imports `src/showcase/`; every `data-feature` has a registry entry whose docs paths exist.
- Accessibility does not regress: keyboard board moves keep focus on the card's menu button and announce; section navigation keyboard-operable and labelled; switching sections adds no Back step; visible focus; colour never the only signal.
- Never start the SPFx serve or the e2e project.

## Review Focus

1. **A host that sizes the app to its content** (a flex-row or `justify-items:start` grid parent): the app must fill the column and never push past it — Task 1's width test at 720/1040/1440.
2. **Portaled surfaces in Fluent** (the task panel renders at `body`, outside the web part element where the tokens are set): pills, badges and comments must still be legible — every token use carries a Fluent-default fallback (Task 1), checked in Task 9's screenshots.
3. **A board move by keyboard after the menu changes** (Move to is now a section of a More menu with Open/Delete after it): focus returns to the More button and the move is announced — Task 5 keeps the existing keyboard test with the new names.
4. **Empty and odd data:** a project with no owner, no tasks, no milestones, no description; a task with no assignee or due date — Overview cards show a quiet "none" line rather than an empty card or a crash (Task 4 test on project 2, which has no owner, objective or milestones).
5. **Switching skins re-mounts the app** — shadcn tokens must not leak into the Fluent skin (Task 1 test: after rescoping, `--card` is unset on the document root and set inside `.speel-shadcn`).

---

### Task 1: Frame, tokens and the width fix

**Files:**

- Create: `samples/spfx-sample/src/app/shared/tokens.ts` — `themeTokens()`
- Create: `samples/spfx-sample/src/app/shared/styles.ts` — `APP_CSS` + `AppStyles`
- Modify: `src/app/TrackerApp.tsx` (root `div.pt-app` always, plus host className; inner `div.pt-frame` is the `pt` container), `src/app/AppShell.tsx` (40px header row, app name `<h2>`, nav rendered only when `SCREENS.length > 1`; `data-feature="app.navigation"` moves to the header)
- Modify: `src/webparts/projectDashboard/ProjectDashboardWebPart.ts` (`onThemeChanged` applies `themeTokens`), `components/ProjectDashboard.module.scss` (`width:100%; min-width:0; box-sizing:border-box`, no padding, no `overflow:hidden`; `:global(.CanvasZone--fullWidth)` gives 32px side padding), `ProjectDashboardWebPart.manifest.json` (`"supportsFullBleed": true`)
- Modify: `src/styles/speel-shadcn.css` (`:root` → `.speel-shadcn`, `.dark` → `.speel-shadcn.dark`; add `--success --warning --danger`)
- Modify: `tests/app/appFixture.tsx` (apply `themeTokens(getTheme())` to the root's host; `initializeIcons("/fonts/")`; `?host=flex|grid&w=<px>` wraps the app in a column of that width whose child is content-sized), `tests/app/harness.ts` (serve `/fonts/*` from `node_modules/@fluentui/font-icons-mdl2/fonts`)
- Test: `tests/unit/tokens.spec.ts`, `tests/app/frame.spec.ts`, `tests/app/shell.spec.ts`, `tests/app/showcase.spec.ts`

**Interfaces:**

- Produces: `themeTokens(theme: { palette: Partial<Record<string,string>>; semanticColors: Partial<Record<string,string>> }): Record<TokenName, string>` where keys are the twelve `--…` names; `AppStyles: React.FC` (renders `<style>`); class names `pt-app pt-frame pt-header pt-toolbar pt-card pt-card-title pt-meta pt-prose pt-grid2 pt-sr-only`.

- [ ] **Step 1: Failing unit test** `tests/unit/tokens.spec.ts`: `themeTokens` maps `bodyBackground`→`--card`,`--background`; `bodyText`→`--foreground`,`--card-foreground`; `neutralLighter`→`--muted`; `neutralSecondary`→`--muted-foreground`; `neutralLight`→`--border`; `themePrimary`→`--primary`,`--ring`; `errorText`→`--danger`; `green`→`--success`; `orangeLighter`→`--warning`; a missing theme value is omitted (never `"undefined"`).
- [ ] **Step 2: Failing app tests** `tests/app/frame.spec.ts`: for each host `flex`, `grid` and width 720/1040/1440, the `.pt-app` box width equals the column's width (±1px) on the portfolio and on `?project=1`; `document.documentElement` has no `--card` while `.speel-shadcn` does (`?showcase=1&skin=shadcn`). Update `shell.spec.ts`: the app name is a heading "Project Tracker"; no `navigation "Main"` while there is one screen. Update `showcase.spec.ts` locators that used `navigation "Main"` / `nav[aria-label="Project sections"]` (the latter moves in Task 3).
- [ ] **Step 3: Run** `npm run test:unit -- tokens` and `npx playwright test --project=app frame shell` — FAIL.
- [ ] **Step 4: Implement** the files above. Every `var(--x)` in `APP_CSS` carries the Fluent default as fallback (`var(--border, #edebe9)`), because Fluent portals sit outside the web part element. `.pt-frame` has `container: pt / inline-size`; `@container pt (max-width: 720px)` stacks `.pt-grid2`.
- [ ] **Step 5: Run** unit + app (full) — PASS. `npm run build:check` — PASS.
- [ ] **Step 6: Commit** `feat(sample): app frame fills the column; theme token bridge; shadcn tokens scoped`.

### Task 2: Shared pieces

**Files:**

- Create: `src/app/shared/StatusPill.tsx`, `HealthBadge.tsx`, `Card.tsx`, `PersonaName.tsx`, `dates.ts`
- Test: `tests/unit/dates.spec.ts`

**Interfaces:**

- Produces: `StatusPill({ status: string | null })` (renders nothing for null); `HealthBadge({ health: Health })` (FontIcon + `HEALTH_LABEL` text; `none` renders "—" muted; icons: late `Warning`/`--danger`, due-soon `Clock`/`--warning` with neutral text, on-track `Completed`/`--success`, done `CheckMark`/`--success`); `Card({ title: string; titleId?: string; children; actions?: ReactNode })` = `<section aria-labelledby>` + h3; `PersonaName({ person: { Title?: string|null; Email?: string|null } | null; size?: 24 | 32; coinOnly?: boolean })` (Fluent `Persona`; coin-only keeps the name as `title` and accessible text); `shortDate(d: Date, today: Date, locale?: string): string`.
- [ ] **Step 1: Failing test** `dates.spec.ts`: `shortDate(new Date(2026,11,29), new Date(2026,11,9), "en-US") === "Dec 29"`; next year → `"Jan 5, 2027"`; previous year includes year.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** (`toLocaleDateString(locale, { month:"short", day:"numeric", year? })`; `dates.ts` imports nothing). **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** with Task 3 (no consumer yet).

### Task 3: Workspace header and section tabs

**Files:**

- Modify: `src/app/workspace/ProjectWorkspace.tsx`
- Test: `tests/app/workspace.spec.ts`

**Interfaces:**

- Consumes: Task 2 components; `useConfirmDelete`, `deleteProjectAsync`, `PROJECT_SECTIONS`, `hrefWith`.
- Produces: tab ids `pt-section-${tab}`, panel `role=tabpanel aria-labelledby=pt-section-${tab}`; the project query includes `Owner`, `Reviewers`, `Program`.

- [ ] **Step 1: Failing tests** (rewrite `workspace.spec.ts`): breadcrumb link "Projects" returns to the portfolio; `heading level 2 "Intranet refresh"`; header shows "Active" pill and a health badge; facts row shows "Avery Park" and labels "Due", "Priority", "Program" with "Northwind rollout"; `tablist "Project sections"` with tab "Overview" `aria-selected=true`; clicking tab Tasks sets `tab=tasks` with no added history and `tabpanel "Tasks"` visible; ArrowRight+Enter from the Overview tab selects Milestones; "Edit project" opens a panel `dialog "Edit: Intranet refresh"`, saving a new title retitles the header and toasts "Project saved"; More → "Delete project" confirms then lands on the portfolio without the project; More → "Copy link" toasts "Link copied".
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement**: Fluent `Pivot` (`headersOnly`, `linkFormat="links"`, `overflowBehavior="menu"`, `getTabId`, `aria-label="Project sections"`, `selectedKey`, `onLinkClick` → `navigate({ tab })`), a full-width `--border` baseline; `ui.Menu` for More (`ui.IconButton` "More" trigger, `ariaLabel="More project actions"`); Edit via `useOverlays().showForm({ surface: "panel", mode: "edit", sections: PROJECT_SECTIONS })`.
- [ ] **Step 4: Run** app suite — PASS; update `showcase.spec.ts` section locator to `tablist "Project sections"`.
- [ ] **Step 5: Commit** `feat(sample): workspace header with tabs, Edit project and More`.

### Task 4: Overview summary

**Files:**

- Modify: `src/app/workspace/OverviewTab.tsx`; create `src/app/workspace/overview.ts` (pure)
- Test: `tests/unit/overview.spec.ts`, `tests/app/workspace.spec.ts`

**Interfaces:**

- Produces: `progressOf(tasks: { Status: string|null }[]): { done: number; total: number; byStatus: { status: TaskStatus; count: number }[] }`; `nextMilestones<T extends { Status; PlannedDate; ForecastDate }>(ms: T[], today: Date, n = 3): T[]` (not Complete, by forecast-else-planned, undated last).
- [ ] **Step 1: Failing unit tests** for both functions (unknown status counts toward To Do as the board does; a Complete milestone is skipped; four open → three soonest).
- [ ] **Step 2: Failing app tests**: Overview shows cards About ("Replace the intranet home page"), Details (no Title/Status/Owner fields; shows "Budget" only when set — project 3), Progress ("1 of 4 tasks done", link "In Progress 1" opens the Tasks tab), Next milestones ("Go live", not "Design sign-off"), Team ("Avery Park", "Owner"); project 2 shows "No milestones coming up" and "No owner yet" without errors.
- [ ] **Step 3: Implement**: `.pt-grid2` (`minmax(0,2fr) minmax(280px,1fr)`, gap 16); Details = `SpeelForm mode="view" allowEdit={false}` over `["StartDate","Budget","Tags","RepoUrl","IsPublic"]` filtered to non-empty values (Ruling: Due/Priority/Program are in the facts row, so they leave Details too); Progress uses `ui.ProgressBar`.
- [ ] **Step 4: Run** — PASS. **Step 5: Commit** `feat(sample): Overview becomes a summary`.

### Task 5: Portfolio

**Files:** Modify `src/app/projects/ProjectsScreen.tsx`, `src/app/projects/projectForm.ts`; Test `tests/app/projects.spec.ts`

- [ ] **Step 1: Failing tests**: the table's header row reads Title, Status, Health, Owner, Program, Due Date, Budget (Priority and Description hidden by default, still in the column chooser); a row's Status is a pill and Health "Late"; "Group: None" menu button → "Status" sets `g=status`; no "View" row action; `New project` modal has sections Basics (with Owner and Reviewers), Details, Categorization — no Team; typing "Av" in Owner offers "Avery Park".
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement**: everything in `SpeelEntityTable`'s `toolbar` (New project, `views.picker`, Group menu); `width="100%"`; Owner via `PersonaName`; health column gets `exportValue`; `PROJECT_SECTIONS` folds Team into Basics.
- [ ] **Step 4: Run** — PASS. **Step 5: Commit** `feat(sample): portfolio toolbar row, pills, badges, personas`.

### Task 6: Tasks board and list

**Files:** Modify `src/app/workspace/tasks/TasksTab.tsx`, `TaskBoard.tsx`, `TaskList.tsx`, `src/entities/Tasks.ts` (`displayFormat: "DateOnly"` on DueDate) + a generated migration (`npm run migrations:add -- TaskDueDateOnly`); Test `tests/app/tasks.spec.ts`

**Interfaces:**

- Produces: `TaskBoard` props `{ projectId; reloadKey; filter: string; onOpen(t); onAdd(status: TaskStatus); onChanged() }`; card menu button name `More actions for "<title>"`.
- [ ] **Step 1: Failing tests** (rename `moveButton` to the More button; keep every existing board test): the keyboard move test still passes with the More menu; More → Open opens the task panel; More → Delete confirms and removes the card; "Add task" at the foot of To Do opens New task with Status To Do; the filter box "Filter tasks" with "Avery" leaves only "Build home page"; lane heading reads `In Progress` with count `2` after a move; Blocked lane is marked; card due date reads `shortDate` form and no time; list rows show due dates without a time; Board/List are buttons with `aria-current` on the active one.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement**: board toolbar `[New task][Board][List] … [Filter tasks]`; list mode puts New task + Board/List into the table's `toolbar` and uses the table's search; lanes `min-height:360px`, stretch, `--muted`, Blocked has a 2px `--danger` top; card = title link, More menu (sections: "Move to" statuses; then Open, Delete), coin `PersonaName coinOnly`, short date, Late / Due soon badge (icon + text).
- [ ] **Step 4: Run** — PASS. **Step 5: Commit** `feat(sample): task board cards, lanes, toolbar; date-only task due dates`.

### Task 7: Task panel

**Files:** Modify `TaskDetailPanel.tsx`, `TaskComments.tsx`, `taskForm.ts` ("Details" section → "Notes"); Test `tests/app/tasks.spec.ts`

- [ ] **Step 1: Failing tests**: panel shows status pill "In Progress", an "Edit" button and a More menu with "Delete task"; view mode hides empty fields (no "Estimate (h)" label for Build home page) and has no section titled "Details" but "Notes" appears in edit mode; Edit → change title → Save toasts "Task saved" and returns to view; comments show "Avery Park" and a timestamp; Post with only spaces shows "Write a comment first." and posts nothing (replaces the disabled-button test).
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** (app-owned mode: `SpeelForm key={mode} mode allowEdit={mode==="edit"}`; Ruling: Post stays enabled and validates, since the disabled primary was nearly invisible). **Step 4: Run** — PASS. **Step 5: Commit** `feat(sample): task panel header, view/edit, comments`.

### Task 8: Milestones and Files

**Files:** Modify `MilestonesTab.tsx`, `FilesTab.tsx`, create `src/app/workspace/fileType.ts` (pure); Test `tests/unit/fileType.spec.ts`, `tests/app/milestones.spec.ts`, `tests/app/files.spec.ts`

**Interfaces:** `fileIconName(fileName: string | null): string` (docx→`WordDocument`, xlsx→`ExcelDocument`, pptx→`PowerPointDocument`, pdf→`PDF`, images→`FileImage`, else `Page`).

- [ ] **Step 1: Failing tests**: `fileIconName` cases; Milestones toolbar row holds New milestone, Status as pill, Health hidden on Complete rows; Files shows the folder "Specs" muted with the name; deleting the only file shows the centred "No files yet" block with an "Upload file" button and no search box.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** (Files loads its own rows and renders `SpeelTable` or the empty block; `width="100%"`). **Step 4: Run** — PASS. **Step 5: Commit** `feat(sample): milestones and files in the section template`.

### Task 9: Docs, registry, screenshots

**Files:** `src/showcase/registry.ts` (workspace.sections → Fluent Pivot + useUrlState; overview, files entries updated; app.navigation on the header), `docs/superpowers/specs/2026-12-08-project-tracker-app-design.md` (Speel gaps: rows used, any added), `samples/spfx-sample/README.md` (Using it), `samples/spfx-sample/tests/README.md` (fixture icons + host param)

- [ ] **Step 1:** Update the docs and registry; run `npm run test:unit` — PASS.
- [ ] **Step 2:** Temporary uncommitted spec captures the ten screens × 1040/1440 × Fluent/shadcn into the scratchpad; review each image against the design; fix what is wrong (each fix with its test where behaviour changes); delete the spec.
- [ ] **Step 3:** From the root: `npm run verify`, `npm run format:check` — PASS.
- [ ] **Step 4: Commit** `docs(sample): tracker styling — README, registry, speel gaps`.
