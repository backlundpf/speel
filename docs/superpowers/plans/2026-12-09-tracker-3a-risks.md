# Project tracker 3a: risks and mitigations — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Owners keep a project's risks and their mitigations in the workspace (Risks tab,
risk panel), management sees one register of open risks on open projects (`?view=risks`), and
the Overview shows the top three open risks. Deleting a project takes its risks and
mitigations.

**Architecture:** Two decorator entities, Risk and Mitigation (migration `AddRisks`). The
rating, the risk ID and "overdue" are computed by pure helpers in `src/app/risks/rating.ts`
(no runtime speel imports), never stored. Both risk tables are `SpeelTable`s (items mode)
over rows from one loader hook, `useRisks`, which includes each risk's mitigations and sorts
by rating. The risk panel follows the task panel: an app-switched view/edit form, then a
mitigations table whose add and edit open a form in a modal. Every delete and the Reopen
action go through a scope; edits and Close go through the form's rollback.

**Tech Stack:** SPFx 1.22 (heft), React 17, Fluent v8, `@speel/*` via file: links, Playwright
(`unit` and offline `app` projects; live `e2e`).

**Spec:** `docs/superpowers/specs/2026-12-09-tracker-3a-risks-design.md` (approved). Parent:
`docs/superpowers/specs/2026-12-08-project-tracker-app-design.md` (rating grid, risk IDs,
open projects). Layout rules: `docs/superpowers/specs/2026-12-09-tracker-styling-design.md`.
Later stages that consume this work: `2026-12-09-tracker-3b-status-design.md`,
`2026-12-09-tracker-3c-reports-design.md`.

## Global Constraints

- Public repo: no consumer, organisation, tenant, account or person names anywhere committed.
  Fictional data only (`contoso`, `example.sharepoint.com`).
- `src/app/**` never imports from `src/showcase/**` (the unit boundary test enforces it).
- Every new `data-feature` gets a registry entry in `src/showcase/registry.ts` (a unit test
  enforces it): `risks.table`, `risk.panel`, `risks.register`, `overview.topRisks`.
- Rating = Likelihood × Impact, H=3 M=2 L=1; 6–9 High, 3–4 Medium, 1–2 Low. Computed in the
  app; **not stored, not a calculated column.**
- Risk ID = `R-` + the Risks item ID zero-padded to two digits (R-01, R-112). Not stored.
- Mitigation Status: Not started, In progress, Done. "Overdue" is shown, never stored: due
  date passed (by calendar date) and not Done.
- Mitigation Strategy: Avoid, Reduce, Transfer, Accept, plus write-in (`fillIn`).
- Pure helpers carry no runtime speel imports (type imports are fine): the unit runner cannot
  load `@speel/core`.
- Styling: tokens and `.pt-*` classes from `src/app/shared/styles.ts` only; spacing
  4/8/12/16/24/32; colour is never the only signal (icon and text); one filled primary button
  per view.
- Direct Fluent use only where the adapter lacks a primitive (FontIcon, Persona, Pivot), each
  already in the parent spec's Speel gaps table.
- Schema changes only via `npm run migrations:add -- AddRisks` (in `samples/spfx-sample`);
  commit the migration `.ts`, its prev-snapshot, `index.ts` and `model-snapshot.json` as
  written.
- Gates, sequential: `npm run build:check`, `npm run test:unit`, `npm run test:app` (sample
  dir) after every task; root `npm run verify` then `npm run format:check` at the end.
  Prettier from the repo root only.
- Stage files by name. Commit trailers: the two lines in the stage brief.
- No `packages/` change is planned. If one turns out necessary: changeset, docs topic page,
  sample still builds, and say so in the report.

## Calls this plan makes beyond the design

- **Both risk tables are `SpeelTable` (items mode), not `SpeelEntityTable`.** The register's
  row rule ("open projects") reads `Project.Status` through a lookup, which neither
  SharePoint's lookup projection nor the fake provider can filter on, and the default order
  (rating) is computed. `SpeelTable` takes `views.table`, `groupBy`, export and print exactly
  as `SpeelEntityTable` does, so the register keeps saved and shared views.
- **Sort:** rating score (1–9) descending, then Id ascending. A risk without a rating (a
  level missing) sorts last.
- **IsOpen and ClosedDate are never edited in the risk form.** Close and Reopen own them.
  - Close: a `DbSet.clone` of the risk with `IsOpen = false` and `ClosedDate` = today, in a
    modal form showing only Closed date. The form's `update(copy)` path applies it and rolls
    back on failure.
  - Reopen: a scope sets `IsOpen = true` and `ClosedDate = null`, then
    `db.entry(risk).reload()`.
  - A closed risk's edit form adds Closed date (so the date stays editable).
- **Defaults are app-enforced.** The decorator `defaultValue` is neither provisioned by
  migrations nor applied by forms, so `IsOpen = true` and `Status = "Not started"` are class
  initializers. (A speel gap, reported as a follow-up; not fixed here.)
- **Deleting a risk is children first:** mitigations save, then the risk is staged, as
  `deleteProjectAsync` does. A mitigation that cannot be deleted keeps its risk.
- **Strategy renders as radio buttons with "Other"** (`radioButtons: true, fillIn: true`).
- **URL:** the workspace Open/All toggle is `risks=all` (replace; Open is absent). The
  register's grouping is `rg=project|owner` (not `g`, which the portfolio owns); its views
  use `tableId: "rk"`. `parseRoute` drops `project` and `tab` on any view but Projects.
- **Top nav:** the existing `nav "Main"` of buttons stays; the current one gets an underline
  (2px `--primary` inset), the styling rule for where-am-I.
- **Refactors for reuse:** `useInlineEdit` out of `TaskDetailPanel` (the view/edit switch
  and its focus moves); `useAppTableViews` out of the portfolio (shared view store and
  views); `HealthBadge` gains an optional `label`; `projectLink` gains an optional `tab`;
  `OPEN_PROJECT_STATUSES` moves to `src/app/projects/openProjects.ts` for 3b and 3c too.
- **A permanent live e2e spec,** `tests/risks.spec.ts`, added to the e2e `testMatch` regex.

## Review Focus

1. **A failed Close or Reopen.** The risk stays as it was, says so, and nothing is left
   pending on the shared context (`__ctx.changeTracker.hasChanges()` false). Task 5 tests.
2. **A partial delete.** A mitigation that cannot be deleted (`failDeletesIn = "Mitigations"`)
   keeps its risk, and a project whose risk or mitigation cannot be deleted is kept. Task 3
   and Task 4 tests.
3. **A risk with a level missing** (edited outside the app) shows Rating "—", sorts last and
   never throws. Task 1 unit test.
4. **The Overdue boundary.** Due today is not overdue; due yesterday is; Done is never
   overdue; no due date is never overdue. Task 1 unit test.
5. **Leaving the register and coming back.** A project link in the register opens that
   project's Risks tab as one Back step, and Back returns to the register with its grouping
   intact. `?view=risks&project=3` drops `project` without adding a Back step. Task 7 tests.

---

### Task 1: The rules — levels, rating, risk ID, overdue

**Files:**

- Create: `samples/spfx-sample/src/entities/riskValues.ts` (plain data, like `taskStatuses.ts`).
- Create: `src/app/risks/rating.ts` (pure).
- Create: `src/app/projects/openProjects.ts` (pure); modify `src/app/projects/ProjectsScreen.tsx`
  to import `OPEN_PROJECT_STATUSES` from it instead of its local `OPEN_STATUSES`.
- Test: `tests/unit/rating.spec.ts` (new), `tests/unit/openProjects.spec.ts` (new).

**Interfaces:**

- `riskValues.ts`:
  - `RISK_LEVELS = ["High", "Medium", "Low"] as const`; `type RiskLevel`.
  - `MITIGATION_STRATEGIES = ["Avoid", "Reduce", "Transfer", "Accept"] as const`.
  - `MITIGATION_STATUSES = ["Not started", "In progress", "Done"] as const`;
    `type MitigationStatus`.
- `rating.ts` (structural inputs, so 3c can pass plain snapshot rows):
  - `type RiskBand = "High" | "Medium" | "Low"`; `interface Rating { score: number; band: RiskBand }`.
  - `rating(likelihood: string | null | undefined, impact: string | null | undefined): Rating | null`.
    Null when either is not a `RiskLevel`.
  - `riskId(id: number): string`.
  - `byRating(a: RatedRow, b: RatedRow): number`, where
    `RatedRow = { Id?: number; Likelihood: string | null; Impact: string | null }`: score
    descending, unrated last, then Id ascending.
  - `type MitigationState = MitigationStatus | "Overdue"`.
  - `mitigationState(m: { Status: string | null; DueDate: Date | null }, today: Date): MitigationState`.
    Overdue exactly when `dueState(m.DueDate, m.Status === "Done", today) === "late"`
    (reuse `dueState` from `projects/health.ts`); otherwise the status, a null or unknown
    status reading "Not started".
  - `mitigationSummary(ms: readonly { Status: string | null; DueDate: Date | null }[], today: Date): { total: number; overdue: number; nextDue: Date | null }`.
    `nextDue` is the earliest DueDate among those not Done.
  - `topRisks<T extends RatedRow & { IsOpen: boolean | null }>(risks: readonly T[], n = 3): T[]`:
    open ones (`IsOpen !== false`), `byRating`, first `n`.
- `openProjects.ts`: `OPEN_PROJECT_STATUSES = ["Planning", "Active", "On Hold"] as const`;
  `isOpenProject(status: string | null | undefined): boolean`.

- [ ] **Step 1: unit tests** in `rating.spec.ts`:
  - all nine cells: H×H 9 High, H×M 6 High, H×L 3 Medium, M×H 6 High, M×M 4 Medium,
    M×L 2 Low, L×H 3 Medium, L×M 2 Low, L×L 1 Low;
  - `rating(null, "High")` and `rating("High", "Bogus")` are null;
  - `riskId`: 1 → "R-01", 9 → "R-09", 12 → "R-12", 112 → "R-112";
  - `byRating`: [L×L Id 1, H×H Id 5, H×H Id 2, null×H Id 3] sorts to Ids [2, 5, 1, 3];
  - `mitigationState` with today = 2026-12-09 local noon: due 2026-12-09 In progress → "In
    progress"; due 2026-12-08 In progress → "Overdue"; due 2026-12-08 Done → "Done"; no due
    date, null status → "Not started";
  - `mitigationSummary` of [Done due −5, In progress due −1, Not started due +3]: total 3,
    overdue 1, `nextDue` the −1 date;
  - `topRisks` of five rows (one closed H×H) returns the three highest open, in order.

  In `openProjects.spec.ts`: Planning, Active and On Hold are open; Complete, null and
  "Bogus" are not.

  Run `npm run test:unit`. Expected: FAIL (modules missing).

- [ ] **Step 2:** Implement the three modules and switch `ProjectsScreen`. Run
      `npm run test:unit && npm run build:check`. Expected: PASS.
- [ ] **Step 3:** Commit `feat(sample): risk rating, risk ID and overdue rules`.

### Task 2: Model — Risk, Mitigation, migration, fixture

**Files:**

- Create: `src/entities/Risk.ts`, `src/entities/Mitigation.ts` (decorators, following
  `Milestone.ts`; the Tasks ↔ TaskComment pair is the model for the inverse).
- Modify: `src/speel/ProjectDashboardContext.ts`: `public risks = this.set(Risk);`,
  `public mitigations = this.set(Mitigation);`.
- Create: the migration, via `npm run migrations:add -- AddRisks`.
- Modify: `tests/app/appFixture.tsx` (seeds below); `tests/README.md` (the fixture's data).

**Interfaces:**

- `Risk` (`@Entity({ list: "Risks" })`):
  - `Title`: `@TextField({ required: true, maxLength: 120, displayName: "Title" })`.
  - `Description`: `@NoteField({ displayName: "Description" })`.
  - `Likelihood`, `Impact`: `@ChoiceField({ options: [...RISK_LEVELS], radioButtons: true, required: true })`,
    typed `RiskLevel | null`.
  - `Owner`: `@ManyToOne(() => Principal, { foreignKey: "OwnerId", displayName: "Owner" })`
    plus `OwnerId`.
  - `IsOpen`: `@BooleanField({ displayName: "Open" })`, initializer `true`.
  - `ClosedDate`: `@DateTimeField({ displayFormat: "DateOnly", displayName: "Closed date", required: (c) => c.values.IsOpen === false })`.
  - `Project`: `@ManyToOne(() => Project, { foreignKey: "ProjectId", displayName: "Project", required: true })`
    plus `ProjectId`.
  - `Mitigations`: `@OneToMany(() => Mitigation, { inverse: (m) => m.Risk })`.
- `Mitigation` (`@Entity({ list: "Mitigations" })`):
  - `Strategy`: `@ChoiceField({ options: [...MITIGATION_STRATEGIES], fillIn: true, radioButtons: true, required: true, displayName: "Strategy" })`,
    typed `string | null`.
  - `ActionPlan`: `@NoteField({ required: true, displayName: "Action plan" })`.
  - `Owner` / `OwnerId` as on Risk.
  - `DueDate`: `@DateTimeField({ displayFormat: "DateOnly", displayName: "Due date" })`.
  - `Status`: `@ChoiceField({ options: [...MITIGATION_STATUSES], required: true, displayName: "Status" })`,
    initializer `"Not started"`.
  - `Risk`: `@ManyToOne(() => Risk, { inverse: (r) => r.Mitigations, foreignKey: "RiskId", displayName: "Risk", required: true })`
    plus `RiskId`.
- Fixture seeds (Risks and Mitigations get item ids 1, 2, … in seed order; later tasks rely
  on these):

  | Id   | Project          | Title                   | L × I           | Owner | Open                   |
  | ---- | ---------------- | ----------------------- | --------------- | ----- | ---------------------- |
  | R-01 | Intranet refresh | Vendor delays           | High × High     | 7     | yes                    |
  | R-02 | Intranet refresh | Content not ready       | Medium × Low    | —     | yes                    |
  | R-03 | Intranet refresh | Budget overrun          | Low × High      | 7     | no, ClosedDate −2 days |
  | R-04 | Vendor audit     | Missing contracts       | Medium × Medium | —     | yes                    |
  | R-05 | Legacy archive   | Archive format obsolete | High × Medium   | —     | yes (project Complete) |

  Mitigations: on R-01, "Reduce" / "Weekly vendor check-in" / due −3 / In progress / owner 7
  (overdue) and "Transfer" / "Penalty clause in the contract" / due +10 / Not started; on
  R-02, "Escalate to the sponsor" (written in) / "Raise at the steering meeting" / due +5 /
  Not started. Capture the Legacy archive id from its `seedRow` (today it is discarded).

- [ ] **Step 1:** Write the entities and context sets, then run
      `npm run migrations:add -- AddRisks` in `samples/spfx-sample`. Read the migration:
      it creates Risks and Mitigations with the fields above (Strategy as a fill-in choice),
      and touches no other list. Expected: exactly that.
- [ ] **Step 2:** Add the fixture seeds and the `tests/README.md` lines.
- [ ] **Step 3:** Run `npm run build:check && npm run test:unit && npm run test:app`.
      Expected: all green; no existing suite notices the new rows.
- [ ] **Step 4:** Commit `feat(sample): risk and mitigation model (AddRisks)`.

### Task 3: A project delete takes its risks and mitigations

**Files:**

- Modify: `deleteProjectAsync` in `src/app/projects/deleteProject.ts`.
- Modify: the two confirm messages ("… and its tasks, milestones and files …") in
  `ProjectsScreen.tsx` and `ProjectWorkspace.tsx`: "… and its tasks, milestones, risks and
  files …".
- Test: `tests/app/projects.spec.ts`.

**Interfaces:**

- Consumes: `Risk`, `Mitigation` (Task 2).
- `deleteProjectAsync` also loads the project's risks (`ProjectId eq`) and their mitigations
  (`RiskId in`, chunked by `IDS_PER_QUERY`, skipped when there are no risks), and removes
  them in the **first** save with the other children. The project is still staged only after
  that save succeeds.

- [ ] **Step 1: app tests** in `projects.spec.ts`:
  - extend "deleting a project takes its tasks, comments, milestones and files": afterwards
    no risk has `ProjectId` 1 and no mitigation has `RiskId` 1, 2 or 3;
  - extend "a project delete that fails removes none of its records": the three Intranet
    risks and three mitigations are still there;
  - new: with `failDeletesIn = "Mitigations"`, deleting Intranet refresh shows "Delete
    failed" and the project is still listed.

  Run `npm run test:app`. Expected: the cascade and the new test FAIL.

- [ ] **Step 2:** Implement. Run `npm run test:app`. Expected: PASS.
- [ ] **Step 3:** Commit `feat(sample): deleting a project takes its risks and mitigations`.

### Task 4: Workspace Risks tab

**Files:**

- Modify: `src/app/route.ts` (`WorkspaceTab` gains `"risks"`; `WORKSPACE_TABS` gains
  `{ tab: "risks", label: "Risks" }` between Milestones and Files).
- Modify: `src/app/workspace/ProjectWorkspace.tsx` (render the tab; the breadcrumb's
  `hrefWith` also clears `risks`).
- Modify: `src/app/shared/HealthBadge.tsx` (optional `label?: string` replacing
  `HEALTH_LABEL[health]` as the text).
- Modify: `src/app/shared/styles.ts` (`.pt-rating` rules).
- Create:
  - `src/app/risks/RatingBadge.tsx`
  - `src/app/risks/useRisks.ts`
  - `src/app/risks/riskColumns.tsx`
  - `src/app/risks/riskForm.ts`
  - `src/app/risks/deleteRisk.ts`
  - `src/app/workspace/RisksTab.tsx`
- Test: `tests/unit/route.spec.ts`, `tests/app/risks.spec.ts` (new).

**Interfaces:**

- Consumes: Task 1's helpers, Task 2's entities.
- `RatingBadge: React.FC<{ rating: Rating | null }>`: `<span className="pt-rating" data-band=…>`
  with a `FontIcon` (aria-hidden) and the band's word; null renders "—" muted.
  - High: `ErrorBadge` icon, text in `--danger`.
  - Medium: `Warning` icon in `--warning`, text in `--foreground`.
  - Low: `Info` icon, text in `--muted-foreground`.
- `useRisks(projectId?: number): { rows: Risk[] | null; error: string | null; reload: () => Promise<void> }`.
  - With `projectId`: every risk of that project.
  - Without: risks with `IsOpen` true, `include(Project)`, kept only when
    `isOpenProject(r.Project?.Status)` (Task 7 uses this).
  - Both `expand(Owner)` and `include(Mitigations)`, then sort with `byRating`.
  - `reload` keeps the old rows on screen until the new ones land (the table stays mounted).
- `riskColumns.tsx` exports `ColumnDescriptor<Risk>` builders shared by both tables:
  - `idColumn`: header "ID", `riskId`, sort by Id;
  - `titleColumn(onOpen)`: a `ui.Link` with the title (or "(Untitled risk)");
  - `ratingColumn`: `RatingBadge`, sort by score, export the band;
  - `ownerColumn`: `PersonaName`;
  - `mitigationsColumn(today)`: the total, then, when any are overdue, a
    `HealthBadge health="late" label="<n> overdue"`; export `"2 (1 overdue)"`, sort by total;
  - `nextDueColumn(today)` (the register only): `shortDate` of `nextDue`, else "—".
- `RISK_SECTIONS: FormSection[]` = one section "Risk":
  `["Title", "Description", "Likelihood", "Impact", "Owner"]`.
  `riskFormSections(risk: Risk): FormSection[]` appends `"ClosedDate"` when
  `risk.IsOpen === false`.
- `deleteRiskAsync(scope: DbContext, riskId: number): Promise<void>`: finds the risk; removes
  its mitigations and saves (when there are any); then stages the risk. The caller's save
  deletes it.
- `RisksTab: React.FC<{ project: Project }>`, marked `data-feature="risks.table"`:
  - URL `risks` via `useUrlState({ risks: urlString() })`: `"all"` shows every row; anything
    else shows `IsOpen !== false` rows.
  - Toolbar (the table's `toolbar` slot): "New risk" (primary), then a
    `role="group" aria-label="Show"` pair of `pt-toggle` buttons "Open" and "All", the
    current one `ariaCurrent: "true"` (the TasksTab idiom).
  - `SpeelTable of={Risk} items=… width="100%"`, `search={{ placeholder: "Search risks" }}`.
    Columns: ID, Title, Rating, Likelihood, Impact, Owner, Mitigations, and Status (a
    `StatusPill` "Open" or "Closed").
  - New risk: `showForm` panel, create, draft
    `Object.assign(new Risk(), { Project: project, ProjectId: project.Id })`,
    `sections: RISK_SECTIONS`; toast "Risk created"; reload.
  - Row actions: edit (`showForm`, `riskFormSections(r)`, toast "Risk saved") and delete
    (`useConfirmDelete`: "Delete risk?", message
    `"<R-nn> <Title>" and its mitigations go to the site recycle bin.`, done "Risk
    deleted").
  - Title opens the risk panel (Task 5; until then nothing).
  - Empty: "No open risks — add one, or show All." in Open; "No risks yet — add one." in
    All. Loading: `ui.Spinner` "Loading risks…". Error: toast "Could not load risks".

- [ ] **Step 1: unit test** in `route.spec.ts`: `tab: "risks"` with project 3 gives
      `"risks"`. Run. Expected: FAIL.
- [ ] **Step 2: app tests** in `risks.spec.ts` (`?project=1&tab=risks`):
  - the tab list reads Overview, Tasks, Milestones, Risks, Files; Risks is selected;
  - rows in order R-01, R-02; R-03 is absent; R-01's Rating reads "High" with an icon;
  - "All" sets `risks=all`, adds no Back step, and shows R-01, R-03, R-02 in that order,
    R-03 with "Closed";
  - R-01's Mitigations cell reads "2" and "1 overdue" (`.pt-health[data-health="late"]`);
  - New risk "Launch slips", High × Medium, then Save: toast "Risk created", and its row
    appears with ID "R-06" and Rating "High";
  - editing R-02's title to "Content late" saves and the row shows it;
  - deleting R-01 after confirming removes the row, and no mitigation with `RiskId` 1
    remains;
  - with `failDeletesIn = "Mitigations"`, deleting R-01 shows "Delete failed" and R-01 is
    still listed.

  Run `npm run test:app`. Expected: FAIL.

- [ ] **Step 3:** Implement. Run `npm run test:unit && npm run test:app && npm run build:check`.
      Expected: PASS.
- [ ] **Step 4:** Commit `feat(sample): workspace Risks tab`.

### Task 5: Risk panel — view, edit, close, reopen, delete

**Files:**

- Create: `src/app/shared/useInlineEdit.ts`; modify
  `src/app/workspace/tasks/TaskDetailPanel.tsx` to use it (behaviour unchanged).
- Create: `src/app/risks/RiskPanel.tsx`, `src/app/risks/closeRisk.ts`.
- Modify: `src/app/workspace/RisksTab.tsx` (the title opens the panel).
- Test: `tests/app/risks.spec.ts`; the existing `tests/app/tasks.spec.ts` must stay green.

**Interfaces:**

- `useInlineEdit(resetKey: unknown): { mode: "view" | "edit"; edit: () => void; backToView: () => void; formArea: React.RefObject<HTMLDivElement>; editButton: React.RefObject<HTMLSpanElement> }`.
  It carries `TaskDetailPanel`'s logic as is: reset to view when `resetKey` changes, focus
  the first field on edit, refocus Edit after save or cancel.
- `reopenRiskAsync(db: DbContext, riskId: number): Promise<void>`: a scope sets
  `IsOpen = true` and `ClosedDate = null` and saves; throws when the risk is gone (the
  `moveTaskAsync` shape).
- `RiskPanel: React.FC<{ risk: Risk | null; onClose: () => void; onChanged: () => void }>`.
  - `SpeelPanel` (size large), title `` `${riskId(id)} · ${title}` ``.
  - Body `data-feature="risk.panel"` and `pt-panel-body`. The head row holds the
    `RatingBadge`, a `StatusPill` "Open" or "Closed", and at the end (view mode only):
    - Edit (secondary);
    - Close (secondary, icon `Completed`) when open, or Reopen (icon `Undo`) when closed;
    - More (…) holding "Delete risk".
  - Form: view mode shows `filledFields` of `riskFormSections(risk)` minus Title; edit mode
    shows `riskFormSections(risk)`, with toast "Risk saved" and `onChanged`.
  - Close:
    1. `draft = db.set(Risk).clone(risk)`, with `IsOpen = false` and `ClosedDate` = local
       midnight today;
    2. `showForm({ surface: "modal", title: "Close <R-nn>", entity: draft, mode: "edit", fields: ["ClosedDate"] })`;
    3. on submit: toast "Risk closed" and `onChanged`.
  - Reopen: `reopenRiskAsync`, then `db.entry(risk).reload()`; toast "Risk reopened" and
    `onChanged`. On failure: toast error "Could not reopen the risk".
  - Delete: as the tab's row action; then `onClose` and `onChanged`.
  - Below the form, a slot for the mitigations section (Task 6).

- [ ] **Step 1:** Extract `useInlineEdit`; run `npm run test:app -- tests/app/tasks.spec.ts`.
      Expected: PASS, unchanged.
- [ ] **Step 2: app tests** in `risks.spec.ts`:
  - clicking "Vendor delays" opens a panel titled "R-01 · Vendor delays" with "High" and
    "Open";
  - Edit, change Impact to Low, Save: toast "Risk saved"; the panel's rating reads
    "Medium"; the table row reads "Medium";
  - Close on R-02: the "Close R-02" form's Closed date is pre-filled and marked required;
    Save: toast "Risk closed", the panel reads "Closed", and after closing the panel R-02 is
    not in the Open view;
  - with `failUpdates`, Close fails: an error shows, R-02 still reads "Open", and
    `__ctx.changeTracker.hasChanges()` is false;
  - in "All", Reopen on R-03: toast "Risk reopened"; storage then has R-03 `IsOpen` true and
    `ClosedDate` null (read through a fresh scope in `page.evaluate`);
  - with `failUpdates`, Reopen fails: "Could not reopen the risk", R-03 still "Closed",
    nothing pending.

  Run. Expected: FAIL.

- [ ] **Step 3:** Implement. Run `npm run test:app && npm run build:check`. Expected: PASS.
- [ ] **Step 4:** Commit `feat(sample): risk panel with close and reopen`.

### Task 6: Mitigations in the risk panel

**Files:**

- Create: `src/app/risks/RiskMitigations.tsx`.
- Modify: `src/app/risks/riskForm.ts` (`MITIGATION_SECTIONS`), `src/app/risks/RiskPanel.tsx`.
- Test: `tests/app/risks.spec.ts`.

**Interfaces:**

- `MITIGATION_SECTIONS`: one section "Mitigation":
  `["Strategy", "ActionPlan", "Owner", "DueDate", "Status"]`.
- `RiskMitigations: React.FC<{ risk: Risk; onChanged: () => void }>`.
  - `<section aria-labelledby=…>` with `<h3>` "Mitigations" (the comments section's layout).
  - Loads `Mitigation where RiskId eq … expand(Owner)`, sorted by DueDate ascending, undated
    last.
  - `SpeelTable` with:
    - toolbar "Add mitigation" (secondary: the panel's main action is the risk itself);
    - columns: Strategy, Action plan (`wrap: true`), Owner (`PersonaName`), Due date, and
      Status (`StatusPill`, plus `HealthBadge health="late" label="Overdue"` when
      `mitigationState` says so);
    - row actions edit and delete;
    - empty message "No mitigations yet — add one."
  - Add:
    `showForm({ surface: "modal", title: "New mitigation for <R-nn>", entity: Object.assign(new Mitigation(), { Risk: risk, RiskId: risk.Id }), mode: "create", sections: MITIGATION_SECTIONS })`;
    toast "Mitigation added".
  - Edit: same modal in edit mode; toast "Mitigation saved".
  - Delete: `useConfirmDelete`, "Delete mitigation?", done "Mitigation deleted".
  - After each: reload its own rows and call `onChanged`, so the risk table's counts follow.

- [ ] **Step 1: app tests** in `risks.spec.ts`:
  - R-01's panel lists "Weekly vendor check-in" with "Overdue" and "Penalty clause in the
    contract" without it;
  - Add mitigation on R-02 with Strategy "Other" and the text "Run a pilot", Action plan
    "Pilot with one team", Save: toast "Mitigation added", the panel lists "Run a pilot",
    and after closing the panel R-02's Mitigations cell reads "2";
  - editing "Penalty clause in the contract" to Status Done saves and shows "Done";
  - deleting "Weekly vendor check-in" removes it, and R-01's cell no longer reads
    "overdue".

  Run. Expected: FAIL.

- [ ] **Step 2:** Implement. Run `npm run test:app && npm run build:check`. Expected: PASS.
- [ ] **Step 3:** Commit `feat(sample): mitigations in the risk panel`.

### Task 7: Portfolio Risks register and the top nav

**Files:**

- Modify: `src/app/route.ts` (`View = "projects" | "risks"`, `VIEWS`; `parseRoute` sets
  `project` and `tab` undefined unless the view is Projects).
- Modify: `src/app/screens.tsx` (`{ view: "risks", label: "Risks", Component: RisksScreen }`).
- Modify: `src/app/AppShell.tsx` and `styles.ts` (each nav item a `<li className="pt-nav-item" data-current>`;
  the current one underlined: `box-shadow: inset 0 -2px 0` `--primary`).
- Create: `src/app/shared/useAppTableViews.ts`; modify `ProjectsScreen.tsx` to use it.
- Modify: `src/app/shared/href.ts` (`projectLink(projectId: number, tab?: WorkspaceTab)`).
- Create: `src/app/risks/RisksScreen.tsx`.
- Test: `tests/unit/route.spec.ts`, `tests/app/shell.spec.ts`, `tests/app/register.spec.ts`
  (new), `tests/app/frame.spec.ts`.

**Interfaces:**

- `useAppTableViews(tableId: string, defaultViews: readonly AppDefaultView[])`: returns
  `useTableViews`'s result, with the portfolio's shared view store (publish allowed when the
  user can add items to the shared-views list). The portfolio keeps `tableId: "pj"`.
- `RisksScreen: React.FC`, marked `data-feature="risks.register"`:
  - `useRisks()` (no project) and `useAppTableViews("rk", [{ name: "Open risks", descriptor: { columns: [] } }])`.
  - Toolbar: the view picker; a "Group: …" `ui.Menu` button (None, Project, Owner) writing
    `rg` (the portfolio's group idiom).
  - `SpeelTable of={Risk}` with `width="100%"`, `{...views.table}`, `columnChooser`, search
    "Search risks", `exportXlsx={{ fileNamePrefix: "risks" }}`,
    `print={{ title: "Risk register" }}`, and `groupBy` from `rg` (`["Project"]` or
    `["Owner"]`).
  - Columns:
    - ID;
    - Title (opens the `RiskPanel`, whose `onChanged` reloads);
    - Project: a `ui.Link` to `projectLink(id, "risks")` whose click navigates
      `{ view: "projects", project: id, tab: "risks" }` (push);
    - Rating, Owner, Mitigations, Next mitigation due.
  - Empty "No open risks on open projects."; loading "Loading risks…".
- `AppShell` shows `nav "Main"` (two screens now) with "Projects" and "Risks";
  `aria-current="page"` stays on the current one.

- [ ] **Step 1: unit tests** in `route.spec.ts`:
  - `{ view: "risks", project: null, tab: null }` gives view "risks";
  - `{ view: "risks", project: 3, tab: "tasks" }` gives `project: undefined`,
    `tab: undefined`.

  Run. Expected: FAIL.

- [ ] **Step 2: app tests:**
  - `shell.spec.ts`: replace "the screen navigation stays hidden…" with: `nav "Main"` lists
    Projects (current) and Risks; clicking Risks sets `view=risks`, adds one Back step, makes
    Risks current, and Back returns to the portfolio.
  - `register.spec.ts` (`?view=risks`):
    - rows R-01, R-04, R-02 in that order; R-03 (closed) and R-05 (Complete project) are
      absent;
    - R-01's Project cell links to `?project=1&tab=risks`; clicking it shows the Intranet
      refresh workspace on Risks, adds one Back step, and Back shows the register again;
    - Group › Project sets `rg=project` and shows group headers "Intranet refresh" and
      "Vendor audit"; after the project link and Back, the headers are still there;
    - clicking "Missing contracts" opens the panel "R-04 · Missing contracts";
    - Export to Excel and Print are offered;
    - `?view=risks&project=3` drops `project` from the URL and adds no Back step.
  - `frame.spec.ts`: at `?view=risks&host=page&w=894`, the document's `scrollWidth` does not
    exceed the column's width.

  Run. Expected: FAIL.

- [ ] **Step 3:** Implement. Run `npm run test:unit && npm run test:app && npm run build:check`.
      Expected: PASS, the portfolio's suites included.
- [ ] **Step 4:** Commit `feat(sample): portfolio risk register and the Projects | Risks nav`.

### Task 8: Overview — Top risks

**Files:**

- Modify: `src/app/workspace/OverviewTab.tsx`.
- Test: `tests/app/workspace.spec.ts`.

**Interfaces:**

- Consumes: `topRisks`, `riskId`, `rating`, `RatingBadge`.
- The Overview's load adds `Risk where ProjectId eq …` to its `Promise.all`.
- A right-column `Card title="Top risks"` with `data-feature="overview.topRisks"`, placed after
  Next milestones:
  - its `actions` is a `ui.Link` "All risks", to `hrefWith({ tab: "risks", risks: null })`,
    navigating `{ tab: "risks" }`;
  - its body is `topRisks(rows)` as `pt-list` rows: the risk ID (muted), the title
    (`pt-grow`), and the `RatingBadge`;
  - none: "No open risks."; loading: `ui.Spinner` "Loading risks…".

- [ ] **Step 1: app tests** in `workspace.spec.ts`:
  - `?project=1` shows a "Top risks" card listing R-01 then R-02, not R-03;
  - "All risks" opens the Risks tab with no Back step added;
  - on Vendor audit, after closing R-04 from its Risks tab, the Overview card reads "No
    open risks.".

  Run. Expected: FAIL.

- [ ] **Step 2:** Implement. Run `npm run test:app && npm run build:check`. Expected: PASS.
- [ ] **Step 3:** Commit `feat(sample): top risks on the Overview`.

### Task 9: Showcase, live seed, e2e, docs

**Files:**

- Modify: `src/showcase/registry.ts`.
- Modify: `src/webparts/adminDashboard/speel/seed.ts`.
- Create: `tests/risks.spec.ts` (live e2e); modify `playwright.config.ts` (add `risks` to the
  e2e `testMatch` regex) and `tests/pages/projectDashboard.page.ts` if helpers are needed.
- Check: the live specs and the page object for anything that assumed one screen or five
  tabs; update it.
- Modify: `samples/spfx-sample/README.md` (the "Using it" section and the URL table: Risks
  tab, `?view=risks`, `risks=all`, `rg=`, the `AddRisks` migration).
- Modify: the parent spec:
  - its data-model Risk row loses "RiskId (R-nn)" (computed, not stored);
  - the Speel gaps "As built" note adds `RatingBadge` to the FontIcon users;
  - Delivery 3a reads `— **done**`.

**Interfaces:** registry entries:

| `data-feature`      | Capabilities                                                                                                                          | Docs                                                                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `risks.table`       | decorator entities with `@OneToMany` inverse; `include` of an inverse collection; `SpeelTable` items mode                             | `speel-core/docs/relationships.md`, `speel-core/docs/loading.md`, `speel-react/docs/tables.md`                                                        |
| `risk.panel`        | `SpeelPanel`; `SpeelForm` view/edit; `DbSet.clone` + `update` (close); `createScope` + `entry.reload` (reopen); fill-in `ChoiceField` | `speel-react/docs/surfaces.md`, `speel-react/docs/forms.md`, `speel-core/docs/entities.md`, `speel-core/docs/scopes.md`, `speel-react/docs/fields.md` |
| `risks.register`    | `useTableViews` + shared view store; `groupBy`; `exportXlsx`; `print`; `include` through a lookup                                     | `speel-react/docs/table-views.md`, `speel-react/docs/table-grouping.md`, `speel-react/docs/table-export.md`                                           |
| `overview.topRisks` | values computed in the app over loaded rows (no stored rating)                                                                        | `speel-core/docs/querying.md`                                                                                                                         |

- Seed: `RISK_SEEDS` per seeded project that has no risks yet (idempotent per project, like
  milestones). Three risks across the bands (one High, one Medium, one Low), owners from the
  user slots. Save them, then add the mitigations with `RiskId` in a second save: one or two
  per risk, one overdue (due −5, In progress), one written in ("Run a pilot").
- `tests/risks.spec.ts` (live):
  1. on a seeded project's Risks tab, create a risk;
  2. add a mitigation with a written-in strategy;
  3. find it on `?view=risks`;
  4. close it, and see it gone from the register;
  5. delete it (cleanup).

- [ ] **Step 1:** Add the registry entries. Drop one temporarily and watch
      `npm run test:unit` FAIL on the integrity test; restore; PASS.
- [ ] **Step 2:** Seed, live spec, page-object updates, README and parent spec.
- [ ] **Step 3:** Run `build:check`, `test:unit` and `test:app`, then the root
      `npm run verify` and `npm run format:check`. Expected: green. Commit
      `docs(sample): risks showcase entries, seed data, README`.
- [ ] **Step 4: live check** (per the stage brief):
  - apply `AddRisks` and seed through `window.pd`; `after.pending` is `[]`;
  - run the full e2e suite, `tests/risks.spec.ts` included;
  - walk every new screen (Risks tab, risk panel with mitigations, the Close form, the
    register grouped, Overview Top risks) in both skins at 1280 and 1600, saving
    screenshots;
  - check the app width holds and nothing overflows sideways.

  Fix any live finding TDD and re-verify it live; delete the temporary `zz*smoke.spec.ts`.
