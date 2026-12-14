# Project tracker 3b: monthly status — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each project's owner writes a short monthly status (RAG, key update, % complete,
progress, issues, next steps) on the workspace's Status tab, pre-filled from what the tracker
already knows. The latest **submitted** RAG becomes the project's health in the workspace
header and the portfolio. The Overview shows the latest status, and the portfolio shows who
still owes this month's status.

**Architecture:** One decorator entity, ProjectStatus (migration `AddStatuses`), with `Month`
stored as `YYYY-MM` text. The month arithmetic, the % suggestion, the carry-forward and the
health rule are pure helpers in `src/app/status/` (no runtime speel imports), shaped over
plain rows so 3c can reuse them. The workspace loads the project's statuses once
(`useProjectStatuses`) and hands them to the header, the Overview and the Status tab. Each
open month is a card. With no status the card offers Start, which creates the record through
a scope after checking that none exists. With a status, the card holds an always-editable
`SpeelForm` whose footer buttons each set `State` in the draft and then submit, so the
`required` predicates on RAG and Key update apply exactly when submitting. The portfolio
loads every status once, no-tracking, for its Health and month-status columns.

**Tech Stack:** SPFx 1.22 (heft), React 17, Fluent v8, `@speel/*` via file: links, Playwright
(`unit` and offline `app` projects; live `e2e`).

**Spec:** `docs/superpowers/specs/2026-12-09-tracker-3b-status-design.md` (approved). Parent:
`docs/superpowers/specs/2026-12-08-project-tracker-app-design.md` (the cycle, one status per
project per month, % Complete rule, open projects). Layout rules:
`docs/superpowers/specs/2026-12-09-tracker-styling-design.md`. Consumer of this work:
`docs/superpowers/specs/2026-12-09-tracker-3c-reports-design.md` (plain status rows,
`openMonths(today, finalised)`, `State = Locked` read-only).

## Depends on 3a

Built on `feat/tracker-risks` as the 3a plan (`docs/superpowers/plans/2026-12-09-tracker-3a-risks.md`)
names it. Reconcile each item with 3a as built before starting the task that uses it.

| 3a item                                                                                                                                                                             | Used by    |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| `src/app/projects/openProjects.ts`: `isOpenProject(status)` (`OPEN_PROJECT_STATUSES`)                                                                                               | Task 8     |
| `src/app/route.ts`: `WorkspaceTab` with `"risks"`; `WORKSPACE_TABS` Overview, Tasks, Milestones, Risks, Files; `View = "projects" \| "risks"`                                       | Task 4     |
| `ProjectWorkspace.tsx`: renders `RisksTab`; the breadcrumb's `hrefWith` clears `risks`                                                                                              | Tasks 4, 7 |
| `deleteProjectAsync`: risks and mitigations in the **first** save; confirm text "… and its tasks, milestones, risks and files …" in `ProjectsScreen.tsx` and `ProjectWorkspace.tsx` | Task 3     |
| `tests/app/projects.spec.ts`: the `recordsOf(page, id)` helper returning `{ tasks, milestones, files, comments, risks, mitigations }`                                               | Task 3     |
| `ProjectsScreen.tsx` Portfolio on `useAppTableViews("pj", DEFAULT_VIEWS)` (`src/app/shared/useAppTableViews.ts`)                                                                    | Task 8     |
| `OverviewTab.tsx`: a `Promise.all` that also loads `Risk`; a right-column "Top risks" card after Next milestones                                                                    | Task 7     |
| `src/app/risks/RatingBadge.tsx` and `.pt-rating` styles: the badge pattern `RagBadge` copies                                                                                        | Task 7     |
| `tests/app/risks.spec.ts`: asserts the tab list "Overview, Tasks, Milestones, Risks, Files"                                                                                         | Task 4     |
| `tests/app/appFixture.tsx`: risk seeds and the captured `legacy` project id; `tests/README.md` fixture lines                                                                        | Task 2     |
| `playwright.config.ts`: `risks` in the e2e `testMatch`; `tests/risks.spec.ts` (live)                                                                                                | Task 9     |
| `src/showcase/registry.ts` 3a entries; seed `RISK_SEEDS`; parent spec "As built" note naming `RatingBadge`                                                                          | Task 9     |
| Entity default convention: class initializer, not `defaultValue` (backlundpf/speel#142), as in `Risk.ts`                                                                            | Task 2     |

**Not used:** `useInlineEdit` (the open-month form is always in edit mode, see the calls
below), `HealthBadge`'s `label` and `projectLink`'s `tab`.

## Global Constraints

- Public repo: no consumer, organisation, tenant, account or person names anywhere committed.
  Fictional data only (`contoso`, `example.sharepoint.com`).
- `src/app/**` never imports from `src/showcase/**` (the unit boundary test enforces it).
- Every new `data-feature` gets a registry entry (a unit test enforces it): `status.month`,
  `status.history`, `overview.latestStatus`.
- One status per project per month; Month is `YYYY-MM` text; uniqueness is checked by the app
  before creating, not by a constraint.
- RAG values are exactly Green, Yellow, Red. They show as a badge with an icon and text, never
  colour alone.
- State values are exactly Draft, Submitted, Locked; default Draft; Locked is set only by 3c.
- Health is the latest **submitted** status's RAG with its month ("Yellow · Nov"); with none,
  the schedule health, labelled as such. A draft never changes health.
- Opening the tab never creates a record. Starting is an explicit button.
- When a month is started: Issues and Next steps copy from the latest earlier status (if any);
  Key update and Progress start blank; % Complete starts at the suggestion; RAG starts unset.
- % suggestion: done estimate-hours ÷ total estimate-hours; task count when no estimates.
- Pure helpers carry no runtime speel imports (type imports are fine).
- Styling: tokens and `.pt-*` classes from `src/app/shared/styles.ts` only; spacing
  4/8/12/16/24/32; one filled primary button per view.
- Direct Fluent use only where the adapter lacks a primitive (FontIcon, Persona, Pivot), each
  in the parent spec's Speel gaps table.
- Schema changes only via `npm run migrations:add -- AddStatuses` (in `samples/spfx-sample`);
  commit the migration `.ts`, its prev-snapshot, `index.ts` and `model-snapshot.json` as
  written. Never hand-write or edit the migration.
- Gates, sequential: `npm run build:check`, `npm run test:unit`, `npm run test:app` (sample
  dir) after every task; root `npm run verify` then `npm run format:check` at the end.
  Prettier from the repo root only.
- Stage files by name. Commit trailers: the two lines in the stage brief.
- No `packages/` change is planned. If one turns out necessary: changeset, docs topic page,
  sample still builds, and say so in the report.

## Calls this plan makes beyond the design

- **The open-month form is always in edit mode** (Draft and Submitted), remounted after each
  save. No view/edit switch: "quick to write" wins. A Locked status shows the same form in
  view mode with no actions.
- **Footer buttons set State, then submit.** Draft: **Submit** and **Save draft**. Submitted:
  **Save** and **Back to draft**. Each calls `ef.form.setFieldValue("State", <state>)` then
  `ef.submit()`. RAG and Key update carry `required: (c) => isSubmittedState(c.values.State)`,
  so the form's own validation is the submit validation, with field-level messages. A failed
  Submit leaves `"Submitted"` in the draft only; **Save draft** resets it to Draft before
  saving, so it never submits by accident.
- **"Submitted" for health means Submitted or Locked** (3c locks submitted statuses). A
  submitted row without a valid RAG or month is skipped.
- **`suggestPercent`:** whole percent, `Math.round`. When any task has an estimate, done hours
  over total hours, counting estimated tasks only. Otherwise done tasks over all tasks. No
  tasks: `null` (the field starts blank).
- **Labels:** `monthName` reads "November", or "December 2025" when the year isn't today's;
  `monthShort` reads "Nov" / "Dec 2025". Title = `"<Project title> — <YYYY-MM>"`.
- **Start goes through a scope.** It checks for an existing row for the project and month
  (`anyAsync`), then adds one with only `ProjectId` set (the seed's FK-only idiom). If a row
  already exists, nothing is created; a warning toast says "<Month> already has a status" and
  the tab reloads.
- **Statuses load once per workspace** (`useProjectStatuses`), shared by the header, the
  Overview and the Status tab. Health renders nothing until the statuses load, so the
  schedule health never flashes first.
- **The schedule fallback** is the existing `HealthBadge` followed by a muted "· schedule".
  The badge's own text stays "Late" / "On track", so the existing exact-text tests keep
  holding.
- **Latest status card** shows the latest _submitted_ status (the health rule), at the top of
  the Overview's right column, with an "Open status" link.
- **The past-months panel** is `showForm` in view mode (`allowEdit: false`), reusing the
  status form's sections.
- **Portfolio month-status column:**
  - its header is `"<Mon> status"` (e.g. "Dec status"), because the portfolio already has a
    "Status" column;
  - it shows the **newest** open month;
  - it reads "—" for projects that aren't open (`isOpenProject`).
- **The portfolio loads every status once**, with a no-tracking query. That's fine at sample
  scale; 3c or stage 5 can narrow it.
- **Primary emphasis:** only the newest open month's card gets a primary button (Start,
  Submit or Save). The older card's buttons are secondary.
- **Tab order:** Overview, Tasks, Milestones, Risks, Files, **Status**. This follows the
  parent spec's order, which also satisfies the design's "after Risks".
- **`useFinalisedMonths()`** returns an empty set until 3c replaces its body. It's the one
  seam where 3c feeds in the finalised months.
- **The e2e `testMatch` is anchored to the top-level `tests/` folder,** so
  `tests/app/<name>.spec.ts` never runs as e2e. Today `risks` also matches
  `tests/app/risks.spec.ts`.
- **Live e2e cleanup** goes through the admin page's `window.pd.ctx.statuses`, because there's
  no in-app delete for statuses.

## Review Focus

1. **A status created elsewhere after the tab loaded.**
   - Start creates no second row, says "<Month> already has a status", and shows the existing
     one.
   - Task 4 test (a row seeded into the provider after load).
2. **A save that fails** (Start, Submit or Back to draft, with `failInserts` or
   `failUpdates`).
   - The card keeps its old state pill.
   - Health doesn't move.
   - The typed text stays in the form.
   - Nothing is left pending (`__ctx.changeTracker.hasChanges()` false).
   - A retry succeeds.
   - Task 4 and Task 5 tests.
3. **Save draft after a blocked Submit** saves State Draft, never Submitted. Task 5 test.
4. **A submitted row with no RAG** (edited outside the app) never becomes health. Health uses
   the latest earlier valid submitted row, else the schedule. Task 1 unit test.
5. **The year boundary.**
   - In January the open months are this January and last December.
   - Labels carry the year ("Dec 2025").
   - A finalised December leaves only January open.
   - Task 1 unit tests.

---

### Task 1: The rules — months, suggestion, carry-forward, health

**Files:**

- Create: `samples/spfx-sample/src/entities/statusValues.ts` (plain data, like
  `taskStatuses.ts`).
- Create: `src/app/status/months.ts`, `src/app/status/statusRules.ts`,
  `src/app/status/reportedHealth.ts` (all pure).
- Test: `tests/unit/months.spec.ts`, `tests/unit/statusRules.spec.ts`,
  `tests/unit/reportedHealth.spec.ts` (new).

**Interfaces:**

- `statusValues.ts`:
  - `RAG_VALUES = ["Green", "Yellow", "Red"] as const`; `type Rag`.
  - `STATUS_STATES = ["Draft", "Submitted", "Locked"] as const`; `type StatusState`.
  - `MONTH_KEY = /^\d{4}-(0[1-9]|1[0-2])$/`.
  - `isSubmittedState(s: string | null | undefined): boolean`: Submitted or Locked.
- `months.ts` (local time throughout):
  - `monthKey(d: Date): string`.
  - `addMonths(key: string, n: number): string`.
  - `openMonths(today: Date, finalised: ReadonlySet<string>): string[]`:
    `[monthKey(today), addMonths(that, -1)]` minus any in `finalised`, newest first.
  - `monthName(key: string, today: Date, locale?: string): string`.
  - `monthShort(key: string, today: Date, locale?: string): string`.
- `statusRules.ts`:
  - `interface StatusRow { Id?: number; ProjectId: number | null; Month: string | null; Rag: string | null; State: string | null; PercentComplete?: number | null; KeyUpdate?: string | null; Issues?: string | null; NextSteps?: string | null }`.
    It's structural, so 3c passes plain rows.
  - `suggestPercent(tasks: readonly { Status: string | null; EstimateHours: number | null }[]): number | null`.
  - `latestBefore<T extends StatusRow>(rows: readonly T[], month: string): T | null`: the
    row with the greatest valid `Month` below `month`, any state.
  - `carryForward(previous: Pick<StatusRow, "Issues" | "NextSteps"> | null): { Issues: string | null; NextSteps: string | null }`.
  - `milestonesHit(ms: readonly { ActualDate: Date | null }[], month: string): number`.
  - `newStatusValues(i: { projectTitle: string | null; month: string; tasks: …as suggestPercent; previous: StatusRow | null }): { Title: string; Month: string; State: "Draft"; Rag: null; KeyUpdate: null; Progress: null; PercentComplete: number | null; Issues: string | null; NextSteps: string | null }`.
    An empty title becomes "(Untitled project)".
  - `monthState(rows: readonly StatusRow[], month: string): "None" | StatusState`. An
    unknown State reads Draft.
- `reportedHealth.ts`:
  - `latestSubmitted<T extends StatusRow>(rows: readonly T[]): T | null`: among rows with
    `isSubmittedState`, a RAG in `RAG_VALUES` and a valid Month, the greatest Month.
  - `type HealthView = { kind: "reported"; rag: Rag; month: string } | { kind: "schedule"; health: Health }`.
  - `healthView(p: Pick<Project, "Status" | "DueDate">, rows: readonly StatusRow[], today: Date): HealthView`.
    Uses `projectHealth` from `projects/health.ts` for the fallback.
  - `healthText(v: HealthView, today: Date, locale?: string): string`: "Yellow · Nov",
    "Late · schedule", or "—" for schedule `none`.
  - `healthRank(v: HealthView): number`: Red/late 0, Yellow/due-soon 1, Green/on-track 2,
    done 3, none 4.

- [ ] **Step 1: unit tests** (locale `"en-US"` wherever a label is asserted):
  - `months.spec.ts`:
    - `monthKey(new Date(2026, 0, 31))` is `"2026-01"`;
    - `addMonths("2026-01", -1)` is `"2025-12"`, `addMonths("2025-12", 1)` is `"2026-01"`,
      `addMonths("2026-05", -13)` is `"2025-04"`;
    - `openMonths(new Date(2026, 11, 9), new Set())` is `["2026-12", "2026-11"]`;
    - `openMonths(new Date(2026, 0, 3), new Set())` is `["2026-01", "2025-12"]`;
    - `openMonths(new Date(2026, 0, 3), new Set(["2025-12"]))` is `["2026-01"]`;
    - with today 2026-01-03: `monthName("2026-01")` "January", `monthName("2025-12")`
      "December 2025", `monthShort("2025-12")` "Dec 2025", `monthShort("2026-01")` "Jan".
  - `statusRules.spec.ts`:
    - `suggestPercent` with estimates: Done 6h, To Do 2h, Done with no estimate, To Do 4h
      gives 50;
    - with no estimates: 1 Done of 4 gives 25;
    - with no tasks: `null`;
    - all Done, no estimates: 100.
    - `carryForward(null)` is both null.
    - `carryForward({ Issues: "Late content", NextSteps: "Ship" })` copies both.
    - `latestBefore` over months 2026-10 (Submitted), 2026-11 (Draft) and 2026-12, for month
      2026-12, returns the 2026-11 row: any state, never the month itself.
    - `milestonesHit` for 2026-12: Dec 1, Dec 31, Nov 30 and null give 2.
    - `newStatusValues` for "Intranet refresh", 2026-12, previous `{ Issues: "A", NextSteps: "B" }`:
      Title "Intranet refresh — 2026-12", State "Draft", Rag/KeyUpdate/Progress null,
      Issues "A", NextSteps "B", PercentComplete from the tasks.
    - `monthState`: no row gives "None"; a Draft row gives "Draft"; a Locked row gives
      "Locked".
  - `reportedHealth.spec.ts` (today 2026-12-09):
    - Submitted 2026-10 Green and Submitted 2026-11 Yellow give
      `{ kind: "reported", rag: "Yellow", month: "2026-11" }`;
    - adding a Draft 2026-12 Red changes nothing (a draft never changes health);
    - a Locked 2026-11 Red counts;
    - a Submitted 2026-11 with Rag null falls back to the 2026-10 Green;
    - no submitted rows: the schedule health of the project (`late` for a due date in the
      past);
    - `healthText`: reported Yellow 2026-11 gives "Yellow · Nov"; schedule late gives
      "Late · schedule"; schedule none gives "—";
    - `healthRank`: Red < Yellow < Green, and late equals Red.

  Run `npm run test:unit`. Expected: FAIL (modules missing).

- [ ] **Step 2:** Implement the four modules. Run `npm run test:unit && npm run build:check`.
      Expected: PASS.
- [ ] **Step 3:** Commit `feat(sample): monthly status rules — months, suggestion, health`.

### Task 2: Model — ProjectStatus, migration, fixture

**Files:**

- Create: `src/entities/ProjectStatus.ts` (decorators, following `Milestone.ts` and 3a's
  `Risk.ts`).
- Modify: `src/speel/ProjectDashboardContext.ts`: `public statuses = this.set(ProjectStatus);`.
- Create: the migration, via `npm run migrations:add -- AddStatuses`.
- Create: `src/app/status/statusForm.ts`.
- Modify: `tests/app/appFixture.tsx` (seeds below); `tests/README.md` (the fixture's data).

**Interfaces:**

- `ProjectStatus` (`@Entity({ list: "ProjectStatuses" })`):
  - `Id` with `@Key`.
  - `Title`: `@TextField({ required: true, maxLength: 255, displayName: "Title" })`. Set by
    Start; not in the form.
  - `Month`:
    `@TextField({ required: true, maxLength: 7, displayName: "Month", validations: [{ validate: (c) => c.value == null || MONTH_KEY.test(String(c.value)), message: "Month must read YYYY-MM." }] })`.
  - `Rag`:
    `@ChoiceField({ options: [...RAG_VALUES], radioButtons: true, displayName: "RAG", required: (c) => isSubmittedState(c.values.State) })`,
    typed `Rag | null`.
  - `PercentComplete`:
    `@NumberField({ min: 0, max: 100, decimalPlaces: 0, displayName: "% complete" })`.
  - `KeyUpdate`:
    `@TextField({ maxLength: 255, displayName: "Key update", required: (c) => isSubmittedState(c.values.State) })`.
  - `Progress`, `Issues`, `NextSteps`: `@NoteField`, plain text, with display names "Progress
    this month", "Issues / blockers" and "Next steps".
  - `State`:
    `@ChoiceField({ options: [...STATUS_STATES], required: true, displayName: "State" })`,
    initializer `"Draft"`.
  - `Project`:
    `@ManyToOne(() => Project, { foreignKey: "ProjectId", displayName: "Project", required: true })`
    plus `ProjectId`.
- `STATUS_SECTIONS: FormSection[]`:
  - `{ title: "Summary", fields: ["Rag", "PercentComplete", "KeyUpdate"] }`;
  - `{ title: "Detail", fields: ["Progress", "Issues", "NextSteps"] }`.
- Fixture seeds. Months come from `monthKey` / `addMonths` (imported from
  `@/app/status/months`), where M is the current month. Item ids are 1–4 in this order, and
  later tasks rely on them.

  | Id  | Project          | Month | State     | RAG    | %   | Key update                       | Issues                   | Next steps                 |
  | --- | ---------------- | ----- | --------- | ------ | --- | -------------------------------- | ------------------------ | -------------------------- |
  | 1   | Intranet refresh | M−2   | Submitted | Green  | 20  | Wireframes signed off            | Content owners not named | Start the home page build  |
  | 2   | Intranet refresh | M−1   | Submitted | Yellow | 25  | Build under way; content is late | Content audit is overdue | Finish the home page build |
  | 3   | Vendor audit     | M     | Draft     | —      | 0   | —                                | —                        | —                          |
  | 4   | Legacy archive   | M−1   | Locked    | Green  | 100 | Archive closed out               | —                        | —                          |

  Rows 1 and 2 also have Progress ("Wireframes reviewed with the sponsor", "Home page build
  started"). Each Title follows `newStatusValues`.

- [ ] **Step 1:** Write the entity, the context set and `statusForm.ts`, then run
      `npm run migrations:add -- AddStatuses` in `samples/spfx-sample`. Read the migration.
      Expected: it creates ProjectStatuses with the fields above (RAG and State as choices,
      PercentComplete as a number 0–100, three notes, the Project lookup) and touches no
      other list.
- [ ] **Step 2:** Add the fixture seeds and the `tests/README.md` lines.
- [ ] **Step 3:** Run `npm run build:check && npm run test:unit && npm run test:app`.
      Expected: all green; nothing reads statuses yet.
- [ ] **Step 4:** Commit `feat(sample): project status model (AddStatuses)`.

### Task 3: A project delete takes its statuses

**Files:**

- Modify: `deleteProjectAsync` in `src/app/projects/deleteProject.ts`.
- Modify: the two confirm messages in `ProjectsScreen.tsx` and `ProjectWorkspace.tsx`, to
  "… and its tasks, milestones, risks, statuses and files …".
- Test: `tests/app/projects.spec.ts`.

**Interfaces:**

- `deleteProjectAsync` also loads `ProjectStatus where ProjectId eq projectId` and removes
  those rows in the **first** save, with the other children. The project is still staged only
  after that save succeeds.

- [ ] **Step 1: app tests** in `projects.spec.ts`:
  - `recordsOf` gains `statuses` (rows with that `ProjectId`): project 1 has 2 before and 0
    after the cascade test, and project 2 still has 1;
  - the confirm text assertion becomes "tasks, milestones, risks, statuses and files";
  - "a project delete that fails removes none of its records": project 1's 2 statuses
    remain;
  - new: with `failDeletesIn = "ProjectStatuses"`, deleting Intranet refresh shows "Delete
    failed" and the project is still listed.

  Run `npm run test:app`. Expected: FAIL.

- [ ] **Step 2:** Implement. Run `npm run test:app`. Expected: PASS.
- [ ] **Step 3:** Commit `feat(sample): deleting a project takes its statuses`.

### Task 4: Status tab — open-month cards, Start, context strip

**Files:**

- Modify: `src/app/route.ts` (`WorkspaceTab` gains `"status"`; `WORKSPACE_TABS` gains
  `{ tab: "status", label: "Status" }` after Files).
- Create:
  - `src/app/status/finalisedMonths.ts`
  - `src/app/status/useProjectStatuses.ts`
  - `src/app/status/startStatus.ts`
  - `src/app/status/StatusMonthCard.tsx`
  - `src/app/workspace/StatusTab.tsx`
- Modify: `src/app/workspace/ProjectWorkspace.tsx` (load the statuses; render the tab).
- Modify: `src/app/shared/styles.ts` (card layout rules, if `pt-grid2` and `pt-list` don't
  cover them).
- Test: `tests/unit/route.spec.ts`, `tests/app/status.spec.ts` (new),
  `tests/app/risks.spec.ts` (3a's tab-list assertion gains Status).

**Interfaces:**

- Consumes: Task 1 helpers; `ProjectStatus` and `STATUS_SECTIONS` (Task 2); `progressOf`
  from `workspace/overview.ts` for tasks done.
- `useFinalisedMonths(): ReadonlySet<string>`: a module-level empty set (3c replaces the
  body).
- `useProjectStatuses(projectId: number): { rows: ProjectStatus[] | null; reload: () => Promise<void> }`:
  - the query: `ProjectStatus where ProjectId eq`, `include(Project)` (the form's required
    Project nav is then present), Month descending;
  - `reload` keeps the old rows until the new ones land;
  - on a load error: toast "Could not load statuses", and `rows` becomes `[]`, so health
    falls back to the schedule.
- `startStatusAsync(db: DbContext, i: { project: Project; month: string; tasks: readonly Tasks[]; previous: StatusRow | null }): Promise<"started" | "exists">`:
  - works through `db.createScope()`;
  - `where ProjectId eq and Month eq … anyAsync()`: if true, returns `"exists"`;
  - otherwise adds `Object.assign(new ProjectStatus(), newStatusValues(…), { ProjectId })`
    and saves;
  - a failed save throws.
- `StatusMonthCard: React.FC<{ project: Project; month: string; status: ProjectStatus | null; previous: ProjectStatus | null; tasks: Tasks[] | null; milestones: Milestone[] | null; emphasis: boolean; onChanged: () => Promise<void> }>`:
  - `Card title="<monthName> status"`; its `actions` is a `StatusPill` of the State.
  - No status:
    - the hint "Starts a draft. % complete is suggested from the tasks; issues and next
      steps carry over from <monthName of previous.Month>; the key update and progress
      start blank.";
    - with no previous: "Starts a draft. % complete is suggested from the tasks; the rest
      starts blank.";
    - then `ui.Button` "Start <monthName> status" (icon `Add`; primary when `emphasis`).
  - On Start:
    - `"started"` → toast "Status started";
    - `"exists"` → `toast.warning("<monthName> already has a status")`;
    - either way, `await onChanged()`;
    - a throw → toast error "Could not start the status".
  - With a status: a `pt-grid2` with the form (Task 5 adds its actions; here a plain edit
    `SpeelForm` with `sections={STATUS_SECTIONS}`) and the context aside.
  - The context aside is `<ul aria-label="From the tracker" className="pt-list">` with:
    - "Tasks done: <done> of <total>" (`progressOf`);
    - "Milestones hit: <milestonesHit(milestones, month)>";
    - "Suggested % complete: <suggestPercent>%", or "—".
  - The aside shows a `ui.Spinner` while tasks or milestones load.
- `StatusTab: React.FC<{ project: Project; statuses: ProjectStatus[] | null; reload: () => Promise<void> }>`:
  - its open-months stack is marked `data-feature="status.month"`;
  - it loads the project's Tasks and Milestones (`Promise.all`);
  - `months = openMonths(new Date(), useFinalisedMonths())`;
  - one `StatusMonthCard` per month, newest first, with `emphasis` on the first, and
    `previous = latestBefore(rows, month)`;
  - `ui.Spinner` "Loading status…" until `statuses` is non-null.
- `ProjectWorkspace` calls `useProjectStatuses(projectId)` and passes `rows` and `reload` to
  `StatusTab`.

- [ ] **Step 1: unit test** in `route.spec.ts`: `tab: "status"` with project 3 gives
      `"status"`. Run. Expected: FAIL.
- [ ] **Step 2: app tests** in `status.spec.ts`. Labels for M and M−1 are computed in the test
      with `monthKey`/`addMonths`/`monthName` from `../../src/app/status/months`, so they
      track the fixture's clock.
  - the tab list reads Overview, Tasks, Milestones, Risks, Files, Status (also in
    `risks.spec.ts`);
  - `?project=1&tab=status` selects Status;
  - opening the tab on every fixture project creates nothing: storage still holds 4 status
    rows (the anti-goal "records created by merely looking");
  - switching to it from Overview sets `tab=status` and adds no Back step;
  - Intranet shows two cards in order: "<M> status" and "<M−1> status";
  - <M> has "Start <M> status" and a hint naming <M−1>;
  - <M−1> shows the pill "Submitted" and the form with Key update "Build under way; content
    is late";
  - Vendor audit (`?project=2&tab=status`), <M> card: "Tasks done: 0 of 1", "Milestones hit:
    0", "Suggested % complete: 0%"; the <M−1> card offers Start with the no-previous hint;
  - Start <M> on Intranet:
    - toast "Status started";
    - the card's pill reads "Draft";
    - % complete reads 25;
    - Issues / blockers reads "Content audit is overdue";
    - Next steps reads "Finish the home page build";
    - Key update and Progress this month are empty;
    - no RAG option is checked;
    - the Start button is gone;
    - storage holds exactly one project-1 row for M, titled "Intranet refresh — <M key>";
  - a status for project 1 and M seeded into `__provider` after the tab has loaded:
    - Start shows "<M> already has a status";
    - the card then shows that row's form;
    - storage still holds exactly one such row;
  - with `failInserts`, Start shows "Could not start the status":
    - the Start button is still there;
    - `__ctx.changeTracker.hasChanges()` is false;
    - after clearing the switch, Start succeeds.

  Run `npm run test:app`. Expected: FAIL.

- [ ] **Step 3:** Implement. Run `npm run test:unit && npm run test:app && npm run build:check`.
      Expected: PASS.
- [ ] **Step 4:** Commit `feat(sample): Status tab — open months and start a status`.

### Task 5: Submit, Back to draft, Locked

**Files:**

- Modify: `src/app/status/StatusMonthCard.tsx`.
- Test: `tests/app/status.spec.ts`.

**Interfaces:**

- `saveAs(ef: EntityForm, state: StatusState): Promise<void>`, local to the card:
  `ef.form.setFieldValue("State", state)`, then `await ef.submit()`, behind a busy ref so a
  double click saves once.
- The form's `actions` (a `SpeelAction<EntityForm>[]`):

  | State     | Actions                                                                                           |
  | --------- | ------------------------------------------------------------------------------------------------- |
  | Draft     | "Submit" (`primary: emphasis`) → `saveAs(ef, "Submitted")`; "Save draft" → `saveAs(ef, "Draft")`  |
  | Submitted | "Save" (`primary: emphasis`) → `saveAs(ef, "Submitted")`; "Back to draft" → `saveAs(ef, "Draft")` |

- `onSaved`:
  - the toast compares the State before and after: Draft→Submitted "Status submitted";
    Submitted→Draft "Status back to draft"; otherwise "Status saved";
  - then it bumps the form's key and runs `await onChanged()`.
- Locked: `SpeelForm mode="view" allowEdit={false}` with the filled `STATUS_SECTIONS` fields,
  plus `<p className="pt-meta">Locked — this month's report is final.</p>`. No actions.

- [ ] **Step 1: app tests** in `status.spec.ts`:
  - Vendor <M> draft, Submit with nothing filled:
    - "RAG is required." and "Key update is required." show;
    - the pill still reads "Draft";
    - storage State is still Draft.
  - Then Save draft: toast "Status saved", and storage State is **Draft** (not Submitted).
  - RAG Red, Key update "Contracts missing", Submit:
    - toast "Status submitted";
    - the pill reads "Submitted";
    - the buttons are now "Save" and "Back to draft";
    - storage has State Submitted and Rag Red.
  - Back to draft: toast "Status back to draft"; the pill reads "Draft"; storage State is
    Draft.
  - With `failUpdates`, Submit on a filled draft:
    - the form shows the error;
    - the pill still reads "Draft";
    - the typed Key update is still in the field;
    - `hasChanges()` is false.
  - After clearing `failUpdates`, Submit succeeds.
  - Legacy archive (`?project=3&tab=status`), <M−1> card:
    - pill "Locked" and the locked note;
    - "Archive closed out" shown as text;
    - no textbox or radio in that card;
    - no Submit, Save or Back to draft.

  Run. Expected: FAIL.

- [ ] **Step 2:** Implement. Run `npm run test:app && npm run build:check`. Expected: PASS.
      If `setFieldValue` on the unrendered `State` field doesn't reach the submitted values
      (the Save-draft test would show it), stop and report. Don't render State as a field
      to work around it: that would be a speel gap, to fix in speel.
- [ ] **Step 3:** Commit `feat(sample): submit a status, and back to draft`.

### Task 6: Past months and the read-only panel

**Files:**

- Create: `src/app/status/PastMonths.tsx`, `src/app/status/RagBadge.tsx`.
- Modify: `src/app/shared/styles.ts` (`.pt-rag` rules beside `.pt-health`).
- Modify: `src/app/workspace/StatusTab.tsx`.
- Test: `tests/app/status.spec.ts`, `tests/app/frame.spec.ts`.

**Interfaces:**

- `RagBadge: React.FC<{ rag: string | null; suffix?: string }>`:
  - renders `<span className="pt-rag" data-rag={rag ?? "none"}>`: a `FontIcon` (aria-hidden),
    then the text `rag`, plus `" · " + suffix` when given;
  - Green: `Completed` icon, text in `--success`;
  - Yellow: `Warning` icon in `--warning`, text in `--foreground`;
  - Red: `ErrorBadge` icon, text in `--danger`;
  - null or unknown: "—" muted, no icon.
- `PastMonths: React.FC<{ rows: ProjectStatus[]; open: readonly string[] }>`:
  - a `<section aria-labelledby=…>` with `<h3>` "Past months", marked
    `data-feature="status.history"`;
  - a `SpeelTable of={ProjectStatus}` over the rows whose Month isn't in `open`, Month
    descending, `width="100%"`.
  - Columns:
    - Month: a `ui.Link` with `monthName` text; sorts by key; exports the key;
    - RAG: `RagBadge`;
    - % (`PercentComplete`, align end);
    - Key update (`wrap: true`);
    - State (`StatusPill`).
  - The Month link opens
    `showForm({ surface: "panel", title: "<monthName> status", entity: row, mode: "view", allowEdit: false, sections })`,
    where `sections` are the `STATUS_SECTIONS` filtered with `filledFields`, empty sections
    dropped.
  - Empty: "No earlier months yet."

- [ ] **Step 1: app tests:**
  - in `status.spec.ts`:
    - Intranet's Past months lists exactly one row: <M−2>, Green (a `.pt-rag` badge), 20, "Wireframes signed
      off", Submitted (no <M−1> row, since that month is open);
    - clicking <M−2> opens a panel titled "<M−2> status" with "Content owners not named",
      and no Edit button and no textbox;
    - Vendor audit reads "No earlier months yet.".
  - in `frame.spec.ts`: at `?project=1&tab=status&host=page&w=894`, the document's
    `scrollWidth` doesn't exceed the column's width.

  Run. Expected: FAIL.

- [ ] **Step 2:** Implement. Run `npm run test:app && npm run build:check`. Expected: PASS.
- [ ] **Step 3:** Commit `feat(sample): past months on the Status tab`.

### Task 7: Health in the header, and the Latest status card

**Files:**

- Create: `src/app/status/ProjectHealthBadge.tsx`.
- Modify: `src/app/workspace/ProjectWorkspace.tsx` (the header badge; pass `latest` to the
  Overview).
- Modify: `src/app/workspace/OverviewTab.tsx`.
- Test: `tests/app/workspace.spec.ts`, `tests/app/status.spec.ts`.

**Interfaces:**

- Consumes: `RagBadge` (Task 6); `healthView`, `latestSubmitted`, `monthShort` (Task 1).
- `ProjectHealthBadge: React.FC<{ view: HealthView; today: Date }>`:
  - reported → `<RagBadge rag suffix={monthShort(month, today)} />`;
  - schedule → `<HealthBadge health />`, then `<span className="pt-meta">· schedule</span>`
    unless the health is `none`.
- Header: in place of the `HealthBadge`, render
  `<ProjectHealthBadge view={healthView(project, rows, today)} today={today} />` once `rows` is non-null,
  and nothing before that.
- `OverviewTab` gains the prop `latest: ProjectStatus | null | undefined`, where `undefined`
  means loading. `ProjectWorkspace` passes `rows && latestSubmitted(rows)`.
  - The card is a right-column `Card title="Latest status"`, **first** in the column, marked
    `data-feature="overview.latestStatus"`.
  - Its `actions` is a `ui.Link` "Open status" to `hrefWith({ tab: "status" })`, navigating
    `{ tab: "status" }`.
  - Body: `RagBadge` and the muted `monthName`, then `KeyUpdate` as `pt-prose`.
  - None: "No status submitted yet."; loading: `ui.Spinner` "Loading status…".

- [ ] **Step 1: app tests:**
  - in `workspace.spec.ts`:
    - "the header shows status, health…": Intranet's header `.pt-rag` reads "Yellow ·
      <M−1 short>" (this replaces "On track");
    - Vendor audit's header reads "Late" and "· schedule": its <M> status is only a draft;
    - Legacy archive's header reads "Green · <M−1 short>": Locked counts as submitted;
    - Intranet's "Latest status" card reads "Yellow", "<M−1>" and "Build under way; content
      is late", and comes before Progress;
    - "Open status" opens the Status tab with no Back step added;
    - Vendor's card reads "No status submitted yet.".
  - in `status.spec.ts`:
    - after Vendor's <M> draft is submitted Red, the header reads "Red · <M short>" without
      a reload;
    - after Back to draft, it reads "Late" again.

  Run. Expected: FAIL.

- [ ] **Step 2:** Implement. Run `npm run test:app && npm run build:check`. Expected: PASS.
- [ ] **Step 3:** Commit `feat(sample): reported health and the latest status`.

### Task 8: Portfolio — Health and the month's status

**Files:**

- Create: `src/app/status/usePortfolioStatuses.ts`.
- Modify: `src/app/projects/ProjectsScreen.tsx` (the Health column; the new column after it).
- Test: `tests/app/projects.spec.ts`.

**Interfaces:**

- `usePortfolioStatuses(): ReadonlyMap<number, ProjectStatus[]> | null`:
  - one `db.set(ProjectStatus).asNoTracking().toArrayAsync()`, grouped by `ProjectId`;
  - on error: toast "Could not load statuses", then an empty map.
- Health column (key `health`, header "Health"):
  - render: `ProjectHealthBadge` over `healthView(r, map.get(id) ?? [], today)`, or nothing
    while the map is null;
  - `exportValue`: `healthText`;
  - `sortValue`: `healthRank`.
- Month-status column:
  - key `monthStatus`; header `` `${monthShort(month, today)} status` ``, with
    `month = openMonths(today, useFinalisedMonths())[0]`. With no open month the header is
    "Month status" and the cells read "—".
  - render: "—" (muted) unless `isOpenProject(r.Status)`; else
    `monthState(rows, month)`, with "None" as muted text and the others as a `StatusPill`;
  - `exportValue`: the same word;
  - `sortValue`: None 0, Draft 1, Submitted 2, Locked 3, "—" 4.

- [ ] **Step 1: app tests** in `projects.spec.ts`:
  - the header-order test reads Title, Status, Health, "<M short> status", Owner, Program,
    Due Date, Budget;
  - "a row shows its status as a pill, its health as a badge": Intranet's Health cell
    `.pt-rag` reads "Yellow · <M−1 short>" (this replaces "On track");
  - "an overdue project reads Late" still passes, and Vendor's cell also reads
    "· schedule";
  - the month-status cells: Intranet "None", Vendor audit "Draft"; in All projects, Legacy
    archive "—";
  - after starting Intranet's <M> status in its workspace, Back to the portfolio shows
    "Draft" in its month-status cell.

  Run. Expected: FAIL.

- [ ] **Step 2:** Implement. Run `npm run test:app && npm run build:check`. Expected: PASS,
      with the portfolio's view and grouping suites unchanged.
- [ ] **Step 3:** Commit `feat(sample): portfolio health from status, and who owes one`.

### Task 9: Showcase, live seed, e2e, docs, live check

**Files:**

- Modify: `src/showcase/registry.ts`.
- Modify: `src/webparts/adminDashboard/speel/seed.ts`.
- Create: `tests/status.spec.ts` (live e2e).
- Modify: `playwright.config.ts`: the e2e `testMatch` becomes
  `/tests\/[^/]*(smoke|fieldDemo|surfaces|folderPlacement|ensureFolders|providerConformance|fixWave|modalSizing|risks|status)\.spec\.ts$/`.
  That's top-level files only, so neither `tests/app/risks.spec.ts` nor
  `tests/app/status.spec.ts` runs as e2e, while the brief's `tests/zz…smoke.spec.ts` temp
  scripts still match.
- Modify: `tests/pages/projectDashboard.page.ts`, only if a helper is needed (for example
  `deleteStatus(projectId, month)` on the admin page).
- Modify: `samples/spfx-sample/README.md`:
  - "Using it": the Status tab bullet; health from the latest submitted status, else the
    schedule; the Overview's Latest status; the portfolio's month-status column;
  - the URL table: `tab` gains `status`;
  - the migration list names `AddStatuses`.
- Modify: the parent spec:
  - the Speel gaps "As built" note adds `RagBadge` to the FontIcon users;
  - Delivery 3b reads `— **done**`.

**Interfaces:**

- Registry entries:

  | `data-feature`          | Capabilities                                                                                                                                                                                                            | Docs                                                                                                                   |
  | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
  | `status.month`          | decorator entity with state-dependent `required` and a `validations` rule; `SpeelForm` custom `actions` over `EntityForm` (`form.setFieldValue` + `submit`); form rollback; `createScope` + `anyAsync` pre-create check | `speel-core/docs/modeling.md`, `speel-react/docs/forms.md`, `speel-core/docs/scopes.md`, `speel-core/docs/querying.md` |
  | `status.history`        | `SpeelTable` items mode; `showForm` view mode with `allowEdit: false`                                                                                                                                                   | `speel-react/docs/tables.md`, `speel-react/docs/surfaces.md`                                                           |
  | `overview.latestStatus` | values computed in the app over loaded rows (health is never stored); `include` of a reference                                                                                                                          | `speel-core/docs/querying.md`, `speel-core/docs/loading.md`                                                            |

- Seed: `STATUS_SEEDS`, per seeded project that has no statuses yet (idempotent per project,
  like milestones).
  - For every seeded project: M−2 and M−1, Submitted, with the RAG cycling Green, Yellow,
    Red by project index, % 30 and 45, and fictional one-line Key updates.
  - M−1's Issues are "Waiting on vendor sign-off" and its Next steps "Finish the build"; the
    e2e checks the carry-forward against these.
  - The first seeded project (Customer Portal) also gets an M Draft.
  - Titles via `newStatusValues`.
- `tests/status.spec.ts` (live, Fluent skin):
  1. On the project page, find a portfolio row whose "<M short> status" cell reads "None".
     Open its title, and note `project` from the URL.
  2. On the Status tab, Start <M>. Issues reads "Waiting on vendor sign-off", and % complete
     holds a number.
  3. Submit: "RAG is required." shows.
  4. Pick Red, type Key update `"e2e <timestamp>"`, Submit. Toast "Status submitted"; the
     header reads "Red · <M short>".
  5. Back to draft. The header shows that project's M−1 RAG again.
  6. Back to the portfolio: the row's cell reads "Draft".
  7. Cleanup, in `finally`: open the admin page and remove that project's M row through
     `window.pd.ctx.statuses`.

- [ ] **Step 1:** Add the registry entries. Drop one temporarily and watch
      `npm run test:unit` FAIL on the integrity test; restore; PASS.
- [ ] **Step 2:** Seed, the testMatch change, the live spec, the README and the parent spec.
      Confirm `npx playwright test --list --project=e2e` (with `PW_E2E` unset, it lists
      without starting a server) names no `tests/app/` file.
- [ ] **Step 3:** Run `build:check`, `test:unit` and `test:app`, then the root `npm run verify`
      and `npm run format:check`. Expected: green. Commit
      `docs(sample): status showcase entries, seed data, README`.
- [ ] **Step 4: live check** (per the stage brief):
  - apply `AddStatuses` and seed through `window.pd`; `after.pending` is `[]`;
  - run the full e2e suite, `tests/status.spec.ts` included;
  - walk every new screen in both skins at 1280 and 1600, saving screenshots under the
    scratchpad's `3b/` folder:
    - the Status tab with a Start card and a draft card;
    - a blocked Submit;
    - a submitted card;
    - the Past months panel;
    - the header and Overview Latest status;
    - the portfolio's Health and month-status columns;
  - check the app width holds and nothing overflows sideways.

  Fix any live finding TDD and re-verify it live; delete the temporary `zz*smoke.spec.ts`.
