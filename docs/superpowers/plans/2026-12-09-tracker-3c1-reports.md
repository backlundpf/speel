# Project tracker 3c-i: monthly reports — builder, Reports screen, finalise — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A report manager picks a month on `?view=reports`, sees who has submitted, previews
the seven-section pack live, finalises it (a frozen snapshot plus locked statuses), reopens it,
and exports the table sections to Excel. The print window is 3c-ii
(`2026-12-09-tracker-3c2-print.md`), which builds on this plan.

**Architecture:** One pure function, `buildReport(input, month, previous)`, turns plain rows
into a `ReportSnapshot`. The preview calls it over freshly loaded data; finalise calls it and
stores the result. The snapshot is split across columns and rows:

- a `MonthlyReport` row, with one Json column per table section;
- one `ReportProject` row per open project, holding that project's section-2 row and
  section-3 page.

A finalised month renders only from what was stored. Finalise and reopen run through a scope
and are safe to retry. Report Managers membership comes from `@speel/identity` once per
session. The table sections are `SpeelTable`s whose `of` is the section's `@JsonShape` class.
That needs a small `@speel/react` fix (Task 1).

**Tech Stack:** SPFx 1.22 (heft), React 17, Fluent v8, `@speel/*` via file: links, Playwright
(`unit` and offline `app` projects; live `e2e`), vitest for the `@speel/react` fix.

**Spec:** `docs/superpowers/specs/2026-12-09-tracker-3c-reports-design.md` (approved). Parent:
`docs/superpowers/specs/2026-12-08-project-tracker-app-design.md`, which has the seven sections,
their row rules, the cycle and access. Layout:
`docs/superpowers/specs/2026-12-09-tracker-styling-design.md`.

## Depends on 3a/3b

This plan is built on the branch after 3a and 3b have landed. Names follow the 3a plan
(`docs/superpowers/plans/2026-12-09-tracker-3a-risks.md`) and the 3b plan (scratchpad
`plans/2026-12-09-tracker-3b-status.md`). Before starting a task, reconcile each item it uses
with what was actually built.

| Item (stage)                                                                                                                                                    | Used by        |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `src/app/risks/rating.ts`: `rating`, `riskId`, `byRating`, `mitigationState`, `type Rating` (3a)                                                                 | 2, 6           |
| `src/app/projects/openProjects.ts`: `isOpenProject` (3a)                                                                                                         | 2, 3           |
| `src/app/risks/RatingBadge.tsx` (3a); `src/app/status/RagBadge.tsx` (3b)                                                                                         | 6              |
| `Risk`, `Mitigation` entities, `ctx.risks` / `ctx.mitigations`; fixture risks R-01…R-05 and three mitigations (3a)                                               | 2, 4, 6, 7     |
| `route.ts`: `View = "projects" \| "risks"`, `parseRoute` drops `project`/`tab` off Projects; `SCREENS` with Risks; `nav "Main"` with the underline (3a)          | 5              |
| `src/app/shared/href.ts`: `projectLink(projectId, tab?)` (3a)                                                                                                    | 5              |
| `src/entities/statusValues.ts`: `RAG_VALUES`, `STATUS_STATES`, `type StatusState`, `MONTH_KEY`, `isSubmittedState` (3b)                                          | 2, 3, 4, 7     |
| `src/app/status/months.ts`: `monthKey`, `addMonths`, `openMonths`, `monthName`, `monthShort` (3b)                                                                | 2, 3, 4, 5     |
| `src/app/status/statusRules.ts`: `interface StatusRow`, `monthState(rows, month)` (3b)                                                                           | 2, 3           |
| `ProjectStatus` entity, `ctx.statuses`; `WorkspaceTab` gains `"status"` (3b)                                                                                     | 4, 5, 7, 8     |
| `src/app/status/finalisedMonths.ts`: `useFinalisedMonths(): ReadonlySet<string>`, which returns an empty set. **3c replaces it** (Task 4)                          | 4              |
| Its callers: `StatusTab` (`openMonths(new Date(), useFinalisedMonths())`) and the portfolio's month-status column in `ProjectsScreen.tsx` (3b)                   | 4              |
| `StatusMonthCard`'s Locked view (`mode="view"`, no actions, "Locked — this month's report is final."); `PastMonths` (3b)                                         | 8              |
| Fixture statuses 1–4: Intranet M−2 Submitted Green, Intranet M−1 Submitted Yellow, Vendor M Draft, Legacy M−1 Locked (3b)                                        | 4–8            |
| e2e `testMatch` anchored to top-level `tests/*.spec.ts` (3b Task 9)                                                                                              | 10             |
| Seed `STATUS_SEEDS`: M−2 and M−1 Submitted for every seeded project; a Customer Portal M Draft (3b)                                                              | 10             |

## Global Constraints

- Public repo: no consumer, organisation, tenant, account or person names anywhere committed.
  Fictional data only (`contoso`, `example.sharepoint.com`).
- `src/app/**` never imports from `src/showcase/**`, and every new `data-feature` has a
  registry entry (both are unit-tested). New marks: `reports.month`, `reports.progress`,
  `reports.sections`.
- **One builder.** `buildReport` is pure: no runtime speel imports (the unit runner can't load
  `@speel/core`), and no `new Date()` inside. The clock arrives as `input.now`.
- Snapshot `version: 1`. Section names are exactly: 1 Executive summary, 2 Project summaries,
  3 Project detail, 4 Risk register, 5 Mitigation strategies, 6 Significant milestones,
  7 Upcoming tasks.
- Open projects are those where `isOpenProject(Status)` holds (Planning, Active, On Hold).
  Submitted means `isSubmittedState` (Submitted or Locked). Drafts are neither included nor
  locked.
- A missing status reads **"No status submitted"** (in Key update and in each detail field).
- Rating comes from 3a's `rating()`. "Open high risks" counts open risks rated High.
- Column budget: **60,000** characters per stored column, measured as `JSON.stringify` of the
  value. That's the codec's own output: dates go out as ISO strings either way. Over budget,
  finalise writes nothing and names the section.
- Report states are exactly Finalising, Finalised and Reopened. A month with no report reads
  "Open" if it's an open month, else "Not finalised".
- The group is named exactly **"Report Managers"**. A non-member sees "Only Report Managers
  can finalise".
- A finalised month renders only from its stored snapshot. Every other month renders a live
  preview.
- Styling: tokens and `.pt-*` classes from `src/app/shared/styles.ts`; spacing 4/8/12/16/24/32;
  one filled primary button per view; a table is never wrapped in a card.
- Schema changes only via `npm run migrations:add -- AddReports`. Commit the migration `.ts`,
  its prev-snapshot, `index.ts` and `model-snapshot.json` exactly as written.
- Gates, run sequentially after every task, in `samples/spfx-sample`: `npm run build:check`,
  `npm run test:unit`, `npm run test:app`. At the end, from the root: `npm run verify`, then
  `npm run format:check`. Run Prettier from the repo root only.
- **One `packages/` change is planned: Task 1, `@speel/react`.** It needs a changeset, a
  `tables.md` delta, and `npm run build -w @speel/react` before any sample gate sees it.
- Stage files by name. Commit trailers: the two lines in the stage brief.

## Calls this plan makes beyond the design

- **`SpeelTable` over a shape needs a speel fix.** `SpeelTable` reads `et.key.propertyName`
  unconditionally (`SpeelTable.tsx:521`). A shape's `EntityType.key` throws ("Shape X has no
  key"), so `of={ReportRiskRow}` crashes. Task 1 makes the key lazy: shapes key by
  `getRowKey`, else by position. It's fixed in speel and not worked around in the app,
  following the parent spec's anti-goal.
- **Save 1 is two saves on one scope.**
  - 1a: upsert the MonthlyReport with `State = Finalising` and the section columns.
  - 1b: replace the ReportProject rows and lock the statuses.

  ReportProject's required `ReportId` needs the report's id, and writing the Finalising
  marker first means any later failure is visible. Save 2 sets Finalised, FinalisedBy and
  FinalisedAt. ReportProject rows go in one save: speel chunks at 100 operations.
- **Finalise refuses a month that's already Finalised** (finalised elsewhere after the screen
  loaded). It returns `"already"`, and the screen warns and reloads, so it never overwrites a
  frozen month.
- **Reopen is one save** (statuses back to Submitted, and the report to Reopened). It's
  offered on Finalised and on Finalising, so a stuck month can be backed out as well as
  retried.
- **Finalise is offered** on open months and on any month whose report is Reopened or
  Finalising. Other months are preview only.
- **Finalise always confirms.** The confirm lists the open projects with no submitted status
  when there are any.
- **Section 6 and section 5 are judged as of `asOf = min(now, last day of the month)`.**
  - "Overdue" means not complete, with its date before `asOf`'s calendar day.
  - The window runs to the last day of month+3.
  - A milestone's date is `ActualDate ?? ForecastDate ?? PlannedDate`.
- **Trend compares the 1–9 score**, against the newest Finalised report whose month is earlier.
  It's stored as a word: Up, Down, Same, New, or "—" when there's no previous month. It renders
  as "↑ Up" etc. All Finalised reports are loaded and picked in code; there's no `lt` on the
  Month text.
- **Shapes hold display values:** owner names as text, and the rating as `Score` plus band.
  `ReportSummary` also carries `Version` and `GeneratedAt`, so no extra columns are needed.
- **`ReportProject` also has a `Title`** (the project's title as it stood), because the list
  needs one. `MonthlyReport`'s inverse is named `Entries`.
- **`useFinalisedMonths()` becomes `ReadonlySet<string> | null`** (null while loading). This
  changes the 3b seam.
  - `StatusTab` shows its spinner until it's non-null, so a finalised month's card never
    flashes.
  - The portfolio treats null as empty.
  - It loads on every mount; there's no cache.
- **Reports screen layout:** stacked `<section>`s with h3 headings, not tabs. Section 1 is
  tiles. Sections 2 and 4–7 are tables. Section 3 says "Project pages are in the print
  layout." until 3c-ii.
  - Progress is shown for months that aren't finalised. A Finalised month shows "Finalised by
    <name> on <date>" instead.
- **Month picker:** a `ui.Dropdown` labelled "Month". Option text is `monthName`; the state is
  the pill beside it. URL `month=YYYY-MM` is replaced, not pushed. An invalid or unoffered
  month is replaced by the default, with no Back step.
- **Loads are sample-scale.**
  - Every Finalised report is loaded for the month list and the trend.
  - The preview loads whole Risks, Mitigations, Milestones and Tasks lists, plus the month's
    statuses. The builder filters.
- **Fixture:**
  - the identity's current user becomes Avery (id 7);
  - "Report Managers" is seeded as group 50 in both fakes, with Avery a member;
  - `?reportGroup=other|none` makes Avery a non-member, or removes the group;
  - `FlakyProvider` gains `failWritesIn`;
  - a Finalised M−3 report is seeded (Task 4).
- **Admin "Ensure Report Managers group"** is a card in `AdminDashboard`. It's tested offline
  through `?fixture=admin`, using a fixture identity provider whose `createGroupAsync` also
  seeds the core fake's site group.
- **A permanent live e2e spec,** `tests/reports.spec.ts`, is added to the e2e `testMatch`.

## Review Focus

1. **A month finalised elsewhere after the screen loaded.**
   - Finalise warns "<Month> is already finalised".
   - It writes nothing: the ReportProject count is unchanged.
   - The screen then shows the snapshot.
   - Task 7 test (a Finalised row seeded into `__provider` after load).
2. **A month too big to store.**
   - Finalise names "Risk register".
   - No MonthlyReport is created, and no status is locked.
   - Task 3 unit test and Task 7 app test.
3. **Things deleted after a finalise.**
   - A finalised month whose project or risk was later deleted still renders.
   - The next month's trend doesn't trip over it.
   - Task 2 unit test (R-99 on a deleted project) and Task 6 (the seeded M−3 shows "Old
     intranet", project 99).
4. **The year boundary.**
   - December's upcoming tasks are January's.
   - In January, the months offered reach back into last year.
   - Task 2 and Task 3 unit tests.
5. **Identity unavailable** (`?fixture=no-identity`, or `isMember` failing).
   - Finalise and Reopen are disabled with "Report Managers can't be checked right now."
   - Nothing throws.
   - Task 7 test.

---

### Task 1: `@speel/react` — `SpeelTable` over a JSON shape

**Files:**

- Modify: `packages/speel-react/src/table/SpeelTable.tsx` (the row-key line, and the generic
  constraint if tsc needs it).
- Test: `packages/speel-react/test/SpeelTable.shape.test.tsx` (new).
- Modify: `packages/speel-react/docs/tables.md`:
  - Capabilities › `SpeelTable`: add one sentence;
  - Boundaries: "Entity must be registered" becomes "Entity or shape".
- Create: `.changeset/speel-table-shapes.md` (`"@speel/react": minor`: "SpeelTable accepts a
  JSON shape as `of`").

**Interfaces:**

- `SpeelTable`'s `of` may be a `@JsonShape` class (an embedded `EntityType`). Its rows key by
  `getRowKey` when given, else by position. Nothing else about entity tables changes.
- If `tsc -p tsconfig.test.json` rejects a shape class without `Id` for `of`/`items` (the weak
  type check against `IEntity`), widen `SpeelTableProps`' constraint so a shape class
  type-checks. Entity callers must still compile unchanged.

- [ ] **Step 1: tests** in the new file. Use the model idiom of `SpeelTable.export.test.tsx`
      with a fluent `mb.shape(Row, …)`, where `Row` has Title (text), Score (number) and
      Due (DateOnly), and no Id. The shape is referenced from an entity's `isMultiJson` so
      the model builds.
  - Two rows render with their cell text.
  - Clicking the Score header sorts ascending.
  - With `getRowKey={(r) => r.Title!}`, the same holds.
  - CSV export through the handle (as the export test does) holds both rows.

  Run `npm test -w @speel/react`. Expected: FAIL with "Shape Row has no key".

- [ ] **Step 2:** Implement. Run `npm test -w @speel/react && npm run typecheck -w @speel/react && npm run build -w @speel/react`.
      Expected: PASS.
- [ ] **Step 3:** Docs delta and changeset. Commit
      `fix(react): SpeelTable accepts a JSON shape as of`.

### Task 2: The builder — `buildReport`

**Files:**

- Create: `src/app/reports/reportTypes.ts` (types only), `src/app/reports/buildReport.ts`
  (pure).
- Test: `tests/unit/buildReport.spec.ts` (new).

**Interfaces:**

- `reportTypes.ts`:
  - `type Trend = "Up" | "Down" | "Same" | "New" | "—"`.
  - `interface ReportSummaryData { Version: number; GeneratedAt: Date; ActiveProjects: number; OnTrack: number; AtRisk: number; OffTrack: number; NoStatus: number; OpenHighRisks: number; MilestonesCompleted: number }`.
    OnTrack, AtRisk and OffTrack count Green, Yellow and Red.
  - `interface ReportProjectData { ProjectId: number; Title: string; Owner: string | null; Rag: string | null; PercentComplete: number | null; KeyUpdate: string; Objective: string | null; Progress: string; Issues: string; NextSteps: string; Submitted: boolean }`.
    When unsubmitted, KeyUpdate, Progress, Issues and NextSteps hold "No status submitted",
    and Rag and PercentComplete are null.
  - `interface ReportRiskData { RiskId: string; Title: string | null; Description: string | null; Project: string | null; Likelihood: string | null; Impact: string | null; Score: number | null; Rating: string | null; Owner: string | null; Trend: Trend; State: "Open" | "Closed" }`.
  - `interface ReportMitigationData { RiskId: string; Strategy: string | null; ActionPlan: string | null; Owner: string | null; DueDate: Date | null; Status: string }`.
    Status is `mitigationState` at `asOf`.
  - `interface ReportMilestoneData { Title: string | null; Project: string | null; PlannedDate: Date | null; ActualOrForecast: Date | null; Status: string }`.
    Status is "Complete", "Overdue", or the milestone's own status.
  - `interface ReportTaskData { Title: string | null; Project: string | null; AssignedTo: string | null; DueDate: Date | null; Status: string | null }`.
  - `interface ReportSnapshot { version: 1; month: string; generatedAt: Date; sections: { summary: ReportSummaryData; projects: ReportProjectData[]; risks: ReportRiskData[]; mitigations: ReportMitigationData[]; milestones: ReportMilestoneData[]; tasks: ReportTaskData[] } }`.
  - `type PreviousReport = { sections: { risks: readonly Pick<ReportRiskData, "RiskId" | "Score">[] } } | null`.
  - `interface ReportInput { now: Date; projects; statuses; risks; mitigations; milestones; tasks }`.
    The rows are structural, so entity instances pass as they are:
    - projects: `{ Id?: number; Title: string | null; Status: string | null; Objective: string | null; Owner: { Title?: string | null } | null }`;
    - statuses: `StatusRow & { Progress?: string | null }`;
    - risks: `RatedRow & { Title; Description; IsOpen: boolean | null; ClosedDate: Date | null; ProjectId: number | null; Owner }`;
    - mitigations: `{ RiskId: number | null; Strategy; ActionPlan; Owner; DueDate: Date | null; Status: string | null }`;
    - milestones: `{ Title; ProjectId; Status; PlannedDate; ForecastDate; ActualDate; Significant: boolean | null }`;
    - tasks: `{ Title; ProjectId; Status; DueDate: Date | null; AssignedTo: { Title?: string | null } | null }`.
- `buildReport(input: ReportInput, month: string, previous: PreviousReport): ReportSnapshot`.
  - `generatedAt = input.now`.
  - Section 2: open projects by Title.
  - Section 4 takes:
    - open risks (`IsOpen !== false`) on open projects;
    - plus risks on open projects whose `ClosedDate` falls in `month`, marked "Closed".

    Sorted with `byRating`.
  - Section 5: mitigations of section-4 risks, in section-4 order, then by DueDate (undated
    last).
  - Section 6: significant milestones on open projects that are:
    - Complete with ActualDate in the month;
    - or not Complete with a date before `asOf`'s day (Overdue);
    - or not Complete with a date from `asOf` through the end of month+3.

    Sorted by date.
  - Section 7: tasks whose `Status !== "Done"`, on open projects, with DueDate in month+1,
    sorted by DueDate.

- [ ] **Step 1: unit tests**, one `test.describe` per section. Use the data below: month
      `"2026-11"`, `now = new Date(2026, 11, 9, 12)`, so `asOf` is Nov 30.
  - **Projects:**
    - 1 "Alpha", Active, owner "Avery Park", Objective "Ship alpha";
    - 2 "Beta", On Hold, no owner;
    - 3 "Gamma", Complete;
    - 4 "Delta", Planning.
  - **Statuses (2026-11):**
    - P1 Submitted Green, 40, "On plan", with Progress, Issues and NextSteps;
    - P2 Draft Red;
    - P4 Locked Yellow, 10, "Slipping";
    - P3 Submitted Green;
    - plus P1 2026-10 Submitted Red.
  - **Section 2:**
    - titles are [Alpha, Beta, Delta];
    - Alpha reads Green, 40, "On plan", Submitted true;
    - Beta reads Rag null, PercentComplete null, KeyUpdate, Progress, Issues and NextSteps
      all "No status submitted", Submitted false (a draft is not a submission);
    - Delta reads Yellow, 10 (Locked counts).
  - **Section 4.** Risks:
    - Id 1: P1, High×High, open;
    - Id 2: P1, Medium×Low, open;
    - Id 3: P1, Low×High, closed 2026-11-15;
    - Id 4: P1, High×Medium, closed 2026-10-20;
    - Id 5: P3, High×High, open;
    - Id 6: P2, Medium×Medium, open.

    Expected:
    - RiskIds are [R-01, R-06, R-03, R-02];
    - R-03 State is "Closed";
    - R-01 has Score 9, Rating "High", Project "Alpha", Owner name.
  - **Trend:** previous risks
    `[{R-01, 6}, {R-06, 4}, {R-02, 4}, {R-99, 9}]` give R-01 Up, R-06 Same, R-03 New,
    R-02 Down. R-99 (its project deleted) causes no error and no row. `previous = null`
    gives "—" everywhere.
  - **Section 5.** Mitigations:
    - m1 on risk 1, Done;
    - m2 on risk 1, In progress, due 2026-11-20;
    - m3 on risk 4;
    - m4 on risk 6, Not started, no due date.

    Expected: RiskIds [R-01, R-01, R-06], with m2's Status "Overdue". m3 is absent.
  - **Section 6.** Milestones, all Significant unless noted:
    - ms1: P1, Complete, actual 2026-11-10;
    - ms2: P1, Complete, actual 2026-10-05;
    - ms3: P1, At Risk, planned 2026-11-25;
    - ms4: P2, Planned, planned 2027-02-15;
    - ms5: P2, Planned, planned 2027-03-15;
    - ms6: P1, Planned, not significant;
    - ms7: P3, Complete, actual 2026-11-12.

    Expected:
    - titles are [ms1, ms3, ms4];
    - ms3 Status "Overdue";
    - ms1 ActualOrForecast is 2026-11-10.
  - **Section 7.** Tasks:
    - t1: P1, To Do, due 2026-12-03;
    - t2: P1, Done, due 2026-12-04;
    - t3: P1, In Progress, due 2027-01-02;
    - t4: P3, To Do, due 2026-12-05;
    - t5: P2, Blocked, due 2026-12-31;
    - t6: P1, To Do, no due date.

    Expected: [t1, t5].
  - **Section 1:**
    - ActiveProjects 3, OnTrack 1, AtRisk 1, OffTrack 0, NoStatus 1;
    - OpenHighRisks 1 (R-03 is closed);
    - MilestonesCompleted 1, which equals the section-6 rows with Status "Complete";
    - Version 1, GeneratedAt `now`;
    - OnTrack + AtRisk + OffTrack + NoStatus equals section 2's length.
  - **The current month judged at today** (`month = "2026-12"`, `now` = Dec 9):
    - a milestone planned Dec 20 is included with its own status, not Overdue;
    - one planned Dec 8 is Overdue;
    - a mitigation due Dec 9 isn't Overdue.
  - **The year boundary:** for `month = "2026-12"`, a task due 2027-01-15 is in section 7,
    and one due 2026-12-20 is not.
  - **Purity:** `buildReport` called twice on the same input gives deep-equal results, and
    leaves the input unmutated (deep-equal to a `structuredClone` taken before).

  Run `npm run test:unit`. Expected: FAIL (module missing).

- [ ] **Step 2:** Implement. Run `npm run test:unit && npm run build:check`. Expected: PASS.
- [ ] **Step 3:** Commit `feat(sample): monthly report builder`.

### Task 3: Size budget, months offered, progress, stored snapshot

**Files:**

- Create: `src/entities/reportValues.ts` (plain data).
- Create (all pure): `src/app/reports/reportSize.ts`, `src/app/reports/reportMonths.ts`,
  `src/app/reports/progress.ts`, `src/app/reports/storedSnapshot.ts`.
- Test: `tests/unit/reportHelpers.spec.ts` (new).

**Interfaces:**

- `reportValues.ts`: `REPORT_STATES = ["Finalising", "Finalised", "Reopened"] as const`;
  `type ReportState`; `REPORT_COLUMN_BUDGET = 60_000`.
- `reportSize.ts`:
  - `interface OversizedColumn { section: string; length: number }`.
  - `checkReportSize(s: ReportSnapshot, budget = REPORT_COLUMN_BUDGET): OversizedColumn | null`.
    It returns the first column over budget, in this order:
    - "Executive summary", "Risk register", "Mitigation strategies", "Significant
      milestones", "Upcoming tasks";
    - then each project entry as `"Project detail: <Title>"`.
  - `oversizedMessage(o: OversizedColumn): string`: `"<section> is too large to store (61,234 characters; the limit is 60,000). Nothing was finalised."`,
    with numbers in `en-US` grouping.
- `reportMonths.ts`:
  - `type MonthReportState = ReportState | "Open" | "Not finalised"`.
  - `finalisedSet(reports: readonly { Month: string | null; State: string | null }[]): Set<string>`.
  - `offeredMonths(today: Date, reports): string[]`, newest first and deduplicated. It
    combines:
    - every valid report Month;
    - `openMonths(today, finalisedSet(reports))`;
    - `monthKey(today)`;
    - M−1 to M−6.
  - `defaultMonth(today, reports): string`: the newest open month, else `monthKey(today)`.
  - `reportState(month: string, report: { State: string | null } | null, open: readonly string[]): MonthReportState`.
  - `canFinalise(s)`: Open, Reopened or Finalising. `canReopen(s)`: Finalised or Finalising.
    `showsSnapshot(s)`: Finalised.
- `progress.ts`:
  - `interface ProgressRow { projectId: number; title: string; state: "Submitted" | "Locked" | "Draft" | "None" }`.
  - `submissionProgress(input: Pick<ReportInput, "projects" | "statuses">, month: string): { rows: ProgressRow[]; submitted: number; total: number; missing: string[] }`.
    It covers open projects only, by title. `state` comes from 3b's `monthState` over that
    project's rows. `missing` holds the titles with neither Submitted nor Locked.
- `storedSnapshot.ts` (structural, no speel runtime):
  - `reportColumns(s: ReportSnapshot): { Summary; Risks; Mitigations; Milestones; Tasks }`.
  - `snapshotFromStored(report: { Month: string | null; Summary: ReportSummaryData | null; Risks: …[] | null; Mitigations; Milestones; Tasks }, entries: readonly { Entry: ReportProjectData | null }[]): ReportSnapshot`.
    - Null columns read `[]`.
    - A null Summary reads zero counts, with GeneratedAt `new Date(0)`.
    - Projects are sorted by Title.
    - `version` and `generatedAt` come from Summary.

- [ ] **Step 1: unit tests:**
  - **`checkReportSize`:**
    - Task 2's snapshot returns null.
    - 400 risks, each with a 200-character Description, return section "Risk register" and
      a length over 60,000.
    - One project whose Progress is 61,000 characters returns "Project detail: Alpha".
    - `oversizedMessage` reads "Risk register is too large to store (61,234 characters; the
      limit is 60,000). Nothing was finalised." for length 61,234.
  - **`offeredMonths`** (today 2026-12-09), with reports 2026-09 Finalised, 2026-11 Reopened
    and 2025-12 Finalised: `["2026-12", "2026-11", "2026-10", "2026-09", "2026-08", "2026-07", "2026-06", "2025-12"]`.
  - **`defaultMonth`:**
    - it is `"2026-12"`;
    - with 2026-12 and 2026-11 both Finalised, it is still `"2026-12"`;
    - with only 2026-12 Finalised, it is `"2026-11"`.
  - **January:** today 2027-01-03 offers 2027-01 and 2026-12 to 2026-07.
  - **`reportState`:**
    - no report and an open month gives "Open";
    - no report and an older month gives "Not finalised";
    - a Reopened report gives "Reopened".
  - **`canFinalise`** is true for Open, Reopened and Finalising, and false for Finalised and
    Not finalised. **`canReopen`** is true for Finalised and Finalising only.
  - **`submissionProgress`** over Task 2's projects and statuses for 2026-11:
    - rows are Alpha Submitted, Beta Draft, Delta Locked;
    - submitted 2, total 3, missing ["Beta"];
    - Gamma is absent.
  - **`snapshotFromStored(…reportColumns(s)…)`** round-trips Task 2's snapshot
    (entries given in reverse order), and all-null columns read empty sections.

  Run. Expected: FAIL.

- [ ] **Step 2:** Implement. Run `npm run test:unit && npm run build:check`. Expected: PASS.
- [ ] **Step 3:** Commit `feat(sample): report size budget, months and progress rules`.

### Task 4: Model — shapes, MonthlyReport, ReportProject, migration, fixture, finalised months

**Files:**

- Create: `src/entities/reportShapes.ts`, `src/entities/MonthlyReport.ts`,
  `src/entities/ReportProject.ts`.
- Modify: `src/speel/ProjectDashboardContext.ts`: `public reports = this.set(MonthlyReport);`
  and `public reportProjects = this.set(ReportProject);`.
- Create: the migration, via `npm run migrations:add -- AddReports`.
- Modify: `src/app/status/finalisedMonths.ts`; `src/app/workspace/StatusTab.tsx`;
  `src/app/projects/ProjectsScreen.tsx` (the null handling, per the calls above).
- Modify: `tests/app/appFixture.tsx`, `tests/README.md`.
- Test: `tests/app/status.spec.ts`.

**Interfaces:**

- `reportShapes.ts`: one `@JsonShape()` class per data interface. Each `implements` it, with
  field initializers of `null` (`GeneratedAt`/`Version` included):
  - `ReportSummary`: NumberFields, plus `GeneratedAt` as `@DateTimeField`;
  - `ReportProjectEntry`;
  - `ReportRiskRow`;
  - `ReportMitigationRow`;
  - `ReportMilestoneRow`;
  - `ReportTaskRow`.

  Field kinds: text is `@TextField`, numbers `@NumberField`, dates
  `@DateTimeField({ displayFormat: "DateOnly" })`, and `Submitted` `@BooleanField`. Nothing
  is `required`.

  Display names are the pack's headers:

  | Field              | Display name      |
  | ------------------ | ----------------- |
  | Project's Title    | "Project"         |
  | Rag                | "Status"          |
  | PercentComplete    | "% Complete"      |
  | KeyUpdate          | "Key Update"      |
  | Progress           | "Progress This Month" |
  | Issues             | "Issues/Blockers" |
  | NextSteps          | "Next Steps"      |
  | RiskId             | "ID" in risks, "Risk ID" in mitigations |
  | Risk's Title       | "Risk"            |
  | ActionPlan         | "Action Plan"     |
  | PlannedDate        | "Planned Date"    |
  | ActualOrForecast   | "Actual/Forecast" |
  | DueDate            | "Due Date"        |
  | AssignedTo         | "Assigned to"     |
  | Milestone's Title  | "Milestone"       |
  | Task's Title       | "Task"            |
- `MonthlyReport` (`@Entity({ list: "MonthlyReports" })`):
  - `Id` (`@Key`).
  - `Title`: `@TextField({ required, maxLength: 255 })`. Its value is `"Report <YYYY-MM>"`.
  - `Month`: `@TextField({ required, maxLength: 7, validations: [MONTH_KEY rule] })`.
  - `State`: `@ChoiceField({ options: [...REPORT_STATES], required })`.
  - `FinalisedBy`: `@ManyToOne(() => Principal, { foreignKey: "FinalisedById", displayName: "Finalised by" })`,
    plus `FinalisedById`.
  - `FinalisedAt`: `@DateTimeField`.
  - `Summary`: `@JsonField({ of: () => ReportSummary })`.
  - `Risks`, `Mitigations`, `Milestones`, `Tasks`: each `@MultiJsonField` of its row shape.
  - `Entries`: `@OneToMany(() => ReportProject, { inverse: (e) => e.Report })`.
- `ReportProject` (`@Entity({ list: "ReportProjects" })`):
  - `Id`; `Title` (required, 255).
  - `ProjectId`: `@NumberField({ decimalPlaces: 0 })`. It's a number, not a lookup.
  - `Report`: `@ManyToOne(() => MonthlyReport, { inverse: (r) => r.Entries, foreignKey: "ReportId", required: true })`,
    plus `ReportId`.
  - `Entry`: `@JsonField({ of: () => ReportProjectEntry })`.
- `useFinalisedMonths(): ReadonlySet<string> | null`. It uses `useSpeelContext()` to read
  `MonthlyReport where State eq "Finalised"` with no tracking, on every mount. It's null
  until that read lands; on error it gives an empty set.
- **Fixture:**
  - `FlakyProvider.failWritesIn: string | null`: any write batch with an op on that list
    title throws "Simulated network failure" before writing anything.
  - Identity: `identityProvider.setCurrentUser(avery)`. "Report Managers" is seeded as id 50
    with `provider.seedPrincipal({ Id: 50, Title: "Report Managers", PrincipalType: 8, LoginName: "Report Managers" })`
    and `identityProvider.seedGroup({ Id: 50, Title: "Report Managers" })`. Then
    `seedMembership(50, 7)`, unless `?reportGroup=other`. `?reportGroup=none` seeds neither
    group.
  - The identity provider is a `LinkedIdentityProvider extends FakeIdentityProvider`:
    - its `createGroupAsync` also calls `provider.seedPrincipal({ …rec, PrincipalType: 8 })`;
    - its `failGroupCreate` switch rejects;
    - it's exposed as `window.__identityProvider`.
  - A Finalised **M−3** report (M from `monthKey`/`addMonths`), with `FinalisedById` 7,
    `FinalisedAt` at the end of M−3, and its JSON columns seeded as `JSON.stringify` strings
    with ISO dates:
    - Summary: `{ Version: 1, GeneratedAt, ActiveProjects: 1, OnTrack: 1, AtRisk: 0, OffTrack: 0, NoStatus: 0, OpenHighRisks: 1, MilestonesCompleted: 0 }`;
    - Risks:
      - R-01: Medium × High, Score 6, Rating High, "Vendor delays", Project "Intranet
        refresh";
      - R-02: Medium × Low, Score 2;
      - R-09 "Old risk", Project "Old intranet";
    - Mitigations: one row, R-01 "Weekly vendor check-in";
    - Milestones and Tasks: `[]`.
  - One ReportProject: Title "Old intranet", ProjectId 99, `ReportId` that report, and an
    Entry of Green, 10, "Kick-off done", Owner "Avery Park", Objective "Replace the old
    intranet", Submitted true. Project 99 doesn't exist.

- [ ] **Step 1:** Write the shapes, the entities and the sets. Run
      `npm run migrations:add -- AddReports`, then read the migration. Expected: it creates
      MonthlyReports and ReportProjects only, with each Json field as a multiline (Note)
      text column and FinalisedBy as a User column.
- [ ] **Step 2: app tests** in `status.spec.ts`:
  - Seed a Finalised MonthlyReport for M−1 into `__provider` (by `page.evaluate`, after
    `openApp(page, "?project=1")`). Then click the Status tab:
    - only the <M> card shows;
    - Past months lists <M−1> and <M−2>.
  - Without that seed, the tab is unchanged: two cards. The seeded M−3 report closes no open
    month.

  Run `npm run test:app`. Expected: the first test FAILs.

- [ ] **Step 3:** Implement the seam, the null handling and the fixture. Run
      `npm run build:check && npm run test:unit && npm run test:app`. Expected: all green,
      every 3a and 3b suite included, with Avery as the current user.
- [ ] **Step 4:** Commit `feat(sample): monthly report model (AddReports)`.

### Task 5: Reports screen — route, month, state, submission progress

**Files:**

- Modify: `src/app/route.ts` (`View` gains `"reports"`, `VIEWS`); `src/app/screens.tsx`
  (`{ view: "reports", label: "Reports", Component: ReportsScreen }` after Risks).
- Create: `src/app/reports/loadReport.ts`, `src/app/reports/useMonthlyReports.ts`,
  `src/app/reports/useReportView.ts`, `src/app/reports/ReportsScreen.tsx`,
  `src/app/reports/ReportHeader.tsx`, `src/app/reports/SubmissionProgress.tsx`.
- Test: `tests/unit/route.spec.ts`, `tests/app/reports.spec.ts` (new), `tests/app/shell.spec.ts`,
  `tests/app/frame.spec.ts`.

**Interfaces:**

- `loadReport.ts` (runtime). Every read goes through `db.set(X).asNoTracking()`, so a scope
  passed in reads through itself:
  - `loadReportInput(db: DbContext, month: string, now: Date): Promise<ReportInput>`. It
    loads:
    - projects, `expand(Owner)`;
    - statuses `where Month eq month`;
    - risks, `expand(Owner)`;
    - mitigations, `expand(Owner)`;
    - milestones `where Significant eq true`;
    - tasks, `expand(AssignedTo)`.
  - `loadPreviousReport(db, month): Promise<PreviousReport>`: of the Finalised reports with
    `Month < month`, the greatest, as `{ sections: { risks: report.Risks ?? [] } }`.
  - `loadStoredSnapshot(db, report: MonthlyReport): Promise<ReportSnapshot>`: its
    `ReportProject where ReportId eq`, through `snapshotFromStored`.
- `useMonthlyReports(): { rows: MonthlyReport[] | null; reload: () => Promise<void> }`:
  - every report, `expand(FinalisedBy)`, no tracking;
  - duplicates for one month keep the lowest Id;
  - on error: toast "Could not load reports", and `[]`.
- `useReportView(month: string, report: MonthlyReport | null, state: MonthReportState)`
  returns
  `{ view: { snapshot: ReportSnapshot; progress: ReturnType<typeof submissionProgress> | null } | null; error: string | null; reload }`:
  - `showsSnapshot(state)` → `loadStoredSnapshot`, with progress null;
  - otherwise → `loadReportInput` + `loadPreviousReport` → `buildReport` and
    `submissionProgress`.
  - It keeps the old view on screen during a reload.
- `ReportsScreen: React.FC`:
  - `useUrlState({ month: urlString() })` (replace);
  - an invalid or unoffered `month` is corrected to `defaultMonth` with `{ replace: true }`
    semantics (no Back step);
  - h2 "Reports";
  - then `ReportHeader`, then (when `view.progress`) `SubmissionProgress`, then the sections
    slot (Task 6).
- `ReportHeader` is marked `data-feature="reports.month"`:
  - a `pt-toolbar` with a `ui.Dropdown` labelled "Month" (options from `offeredMonths`, text
    `monthName(key, today)`), and a `StatusPill` of the `MonthReportState`;
  - an actions slot at the end (Tasks 7 and 8);
  - a Finalised month: `<p className="pt-meta">Finalised by <name> on <shortDate></p>`.
- `SubmissionProgress` is marked `data-feature="reports.progress"`:
  - a `Card title="Submissions"` whose `actions` is a `pt-meta` "<n> of <total> submitted";
  - a `pt-list` of rows:
    - the project title as a `ui.Link` to `projectLink(id, "status")`, whose click navigates
      `{ view: "projects", project: id, tab: "status" }` (push);
    - then a `StatusPill` of the state, or muted "None";
  - empty: "No open projects.".

- [ ] **Step 1: unit test** in `route.spec.ts`: `{ view: "reports", project: 3, tab: "tasks" }`
      gives view "reports", with project and tab undefined. Run. Expected: FAIL.
- [ ] **Step 2: app tests.** Month labels are computed in the test from `months.ts`, as 3b's
      tests do.
  - In `shell.spec.ts`, `nav "Main"` lists Projects, Risks and Reports. Clicking Reports sets
    `view=reports` and adds one Back step.
  - In `reports.spec.ts` (`?view=reports`):
    - **Months:**
      - the URL gains `month=<M key>` without a Back step;
      - the Month dropdown reads <M>;
      - its options list M, M−1, … M−6 newest first, and include M−3;
      - the pill reads "Open".
    - **Choosing <M−1>:**
      - sets `month=<M−1 key>` and adds no Back step;
      - Submissions reads "1 of 2 submitted";
      - its rows are Intranet refresh "Submitted" and Vendor audit "None";
      - Legacy archive is absent.
    - **<M>:** "0 of 2 submitted", and Vendor audit "Draft".
    - **The Intranet refresh link** opens its Status tab (`?project=1&tab=status`) with one
      Back step, and Back returns to Reports on the same month.
    - **<M−3>:**
      - the pill reads "Finalised";
      - "Finalised by Avery Park" shows;
      - no Submissions card.
    - **<M−4>:** the pill reads "Not finalised".
    - **`?view=reports&month=bogus`:** becomes `month=<M key>`, with no Back step added.
  - In `frame.spec.ts`: at `?view=reports&host=page&w=894`, `scrollWidth` doesn't exceed the
    column's width.

  Run. Expected: FAIL.

- [ ] **Step 3:** Implement. Run `npm run test:unit && npm run test:app && npm run build:check`.
      Expected: PASS.
- [ ] **Step 4:** Commit `feat(sample): Reports screen — months, state and submissions`.

### Task 6: Report sections — preview and snapshot, with Excel

**Files:**

- Create: `src/app/reports/ReportSections.tsx`, `src/app/reports/SummaryTiles.tsx`,
  `src/app/reports/sectionColumns.tsx`.
- Modify: `src/app/reports/ReportsScreen.tsx`; `src/app/shared/styles.ts` (`.pt-tiles` if
  `pt-counts`/`pt-facts` don't fit).
- Test: `tests/app/reports.spec.ts`.

**Interfaces:**

- `ReportSections: React.FC<{ snapshot: ReportSnapshot; month: string }>` is marked
  `data-feature="reports.sections"`. It renders one `<section aria-labelledby>` per section,
  with its h3 named exactly as in the Global Constraints, in order 1–7:
  - **1:** `SummaryTiles`. Its labelled tiles are Active projects, On track, At risk, Off
    track, No status, Open high risks and Milestones completed.
  - **2:** a `SpeelTable of={ReportProjectEntry} items={projects}`. Columns: Project, Owner,
    Status (`RagBadge`; exports the word, or "No status"), % Complete, and Key Update
    (`wrap`).
  - **3:** `<p className="pt-meta">Project pages are in the print layout.</p>`.
  - **4:** `of={ReportRiskRow}`. Columns:
    - ID, Risk, Project, Likelihood, Impact;
    - Rating: `RatingBadge` over `{ score: Score, band: Rating }`, or null; sorts by Score;
    - Owner;
    - Trend: renders "↑ Up", "↓ Down", "→ Same", "New" or "—"; exports the word;
    - Status: a `StatusPill` of State.
  - **5:** `of={ReportMitigationRow}`: Risk ID, Strategy, Action Plan (wrap), Owner, Due
    Date, Status (a `StatusPill`, plus `HealthBadge health="late" label="Overdue"` when
    Overdue).
  - **6:** `of={ReportMilestoneRow}`: Milestone, Project, Planned Date, Actual/Forecast,
    Status.
  - **7:** `of={ReportTaskRow}`: Task, Project, Assigned to, Due Date, Status.
  - Every table has `width="100%"` and
    `exportXlsx={{ fileNamePrefix: "report-<YYYY-MM>-<projects|risks|mitigations|milestones|tasks>" }}`.
  - Empty messages:
    - 2: "No open projects.";
    - 4: "No risks to report.";
    - 5: "No mitigations.";
    - 6: "No significant milestones in the window.";
    - 7: "No tasks due next month."
- While the view loads, show `ui.Spinner` "Loading report…". On error, a `ui.MessageBar`
  error "Could not load the report".

- [ ] **Step 1: app tests** in `reports.spec.ts`:
  - **<M> (preview):**
    - the seven headings appear in order;
    - section 4's IDs, top to bottom, start R-01, R-04, R-02;
    - R-05 (a Complete project) is absent;
    - R-01's Trend reads "↑ Up" and R-02's "→ Same", against the seeded M−3;
    - R-04 reads "New".
  - **R-03** shows "Closed" in section 4 for the month its ClosedDate falls in (computed in
    the test as `monthKey` of today − 2 days).
  - **Section 5 for <M>:**
    - lists "Weekly vendor check-in" with "Overdue";
    - lists "Raise at the steering meeting".
  - **Section 1 for <M>:** Active projects 2, No status 2, Open high risks 1.
  - **Section 2 for <M>:** Vendor audit reads "No status submitted" (its M row is a draft).
  - **<M−3> (snapshot):**
    - section 2 lists "Old intranet" (project 99 no longer exists) and not "Intranet
      refresh";
    - section 4 lists R-09 "Old risk";
    - section 1 Active projects reads 1.
  - **Excel:**
    - each of the five table sections has an "Export Excel" button;
    - clicking section 4's starts a download whose name starts with `report-<M key>-risks`.

  Run. Expected: FAIL.

- [ ] **Step 2:** Implement. Run `npm run test:app && npm run build:check`. Expected: PASS.
- [ ] **Step 3:** Commit `feat(sample): report sections, live preview and frozen snapshot`.

### Task 7: Finalise, gated to Report Managers

**Files:**

- Create: `src/app/reports/finaliseMonth.ts`, `src/app/reports/reportManagers.ts`,
  `src/app/reports/useReportManager.ts`.
- Modify: `src/app/reports/ReportHeader.tsx`, `src/app/reports/ReportsScreen.tsx`.
- Test: `tests/app/finalise.spec.ts` (new).

**Interfaces:**

- `reportManagers.ts`:
  - `REPORT_MANAGERS = "Report Managers"`;
  - `type ManagerState = "member" | "not-member" | "no-group"`;
  - `reportManagerState(identity: SpeelIdentity): Promise<ManagerState>`. It calls
    `groups.getByName(REPORT_MANAGERS)`; null gives `"no-group"`; otherwise
    `groups.isMember(group)`. It doesn't pass the name, because `isMember("…")` throws when
    the group is missing.
- `useReportManager(): ManagerState | "checking" | "unavailable"`:
  - it reads `useIdentity()`; no identity gives "unavailable";
  - each identity is asked once per session (a module `WeakMap<SpeelIdentity, Promise<ManagerState>>`);
  - a rejection gives "unavailable".
- `finaliseMonth.ts`:
  - `class OversizedReportError extends Error`, with `column: OversizedColumn`. Its message
    is `oversizedMessage`.
  - `finaliseMonthAsync(db: ProjectDashboardContext, month: string, by: { userId: number | null }, now = new Date()): Promise<"finalised" | "already">`.
    Through **one** `db.createScope()`, in order:
    1. Read the month's report (tracked). If it's `"Finalised"`, return `"already"`.
    2. Build: `loadReportInput(scope, month, now)` and `loadPreviousReport`, then
       `buildReport`. If `checkReportSize` finds a column, throw `OversizedReportError`
       before any write.
    3. **Save 1a:** upsert the report with Title `"Report <month>"`, Month,
       `State = "Finalising"` and `reportColumns(snapshot)`.
    4. **Save 1b:**
       - remove that report's existing ReportProjects (tracked read);
       - add one per `snapshot.sections.projects`: Title, ProjectId, `ReportId: report.Id`,
         Entry;
       - set every status `where Month eq month and State eq "Submitted"` to `"Locked"`.
    5. **Save 2:** `State = "Finalised"`, `FinalisedById = by.userId`, `FinalisedAt = now`.

    Any throw after 1a leaves the report as Finalising.
- `ReportHeader` actions (Finalise):
  - Shown when `canFinalise(state)`. It's labelled "Finalise", or "Finalise again" when
    Finalising. It's the view's primary button.
  - When `useReportManager()` isn't `"member"`, it's disabled, with a `pt-meta` line:
    - not-member: "Only Report Managers can finalise.";
    - unavailable: "Report Managers can't be checked right now.";
    - checking: nothing.
  - no-group: a `ui.MessageBar intent="info"` reading "There is no Report Managers group
    yet. A site owner can create it on the Admin page."
  - A month that isn't finalisable and not Finalised gets `pt-meta` "Preview only — this
    month is no longer open for finalising."
  - Finalising: a `ui.MessageBar intent="error"` reading "Finalise did not complete. Nothing
    in this month is final yet." Its action is "Finalise again" (the same handler).
  - Handler:
    1. `confirm({ title: "Finalise <monthName>?", confirmText: "Finalise", message })`. The
       message reads "This freezes the report and locks the month's submitted statuses."
       and, when `progress.missing` isn't empty, adds "These open projects have no submitted
       status and will show "No status submitted":" plus a `<ul>` of titles.
    2. `tasks.run(…, { label: "Finalising <monthName>…", blocking: true })`, with
       `by.userId` from `useCurrentUser()`.
    3. The outcome:
       - `"finalised"`: toast "<monthName> finalised";
       - `"already"`: `toast.warning("<monthName> is already finalised")`;
       - `OversizedReportError`: toast error with its message, titled "Finalise stopped";
       - any other error: toast error titled "Finalise did not complete".
    4. In every case, reload the reports and the view.

- [ ] **Step 1: app tests** in `finalise.spec.ts`. Read storage with `page.evaluate` over
      `__ctx.reports` and `__ctx.reportProjects` through a fresh scope, as 3a's tests do.
  - **Finalise <M−1>.** First seed a Vendor audit <M−1> **Draft** status into `__provider`.
    - The confirm lists "Vendor audit".
    - Confirming shows toast "<M−1> finalised", pill "Finalised", and "Finalised by Avery
      Park".
    - Storage: one M−1 report, State Finalised, FinalisedById 7.
    - Two ReportProjects: Intranet refresh and Vendor audit.
    - Status 2 is Locked, the seeded draft is still Draft, and status 4 is still Locked.
  - **Frozen after live changes.** After finalising <M−1>:
    - rename Intranet refresh to "Intranet relaunch", and close R-01, both through
      `__ctx`;
    - click Projects, then Reports. This remounts in the app; a page reload would reset the
      in-memory fixture.
    - Pick <M−1>: section 2 still reads "Intranet refresh", and R-01 still reads "Open".
  - **Failure in the middle.** With `failWritesIn = "ReportProjects"`, Finalise <M>:
    - toast "Finalise did not complete";
    - the pill reads "Finalising";
    - the error bar shows "Finalise again";
    - `__ctx.changeTracker.hasChanges()` is false;
    - storage holds an M report, State Finalising, with 0 ReportProjects.

    Clear the switch, then Finalise again: the pill reads "Finalised", storage has State
    Finalised, 2 ReportProjects, and exactly one M report.
  - **Finalised elsewhere.** After load, seed a Finalised M−1 report into `__provider`. Then
    Finalise <M−1>:
    - "is already finalised";
    - no ReportProjects were added for it;
    - the pill reads "Finalised".
  - **Over budget.** Seed 300 risks on Intranet refresh, each with a 250-character
    Description, then Finalise <M>:
    - the toast contains "Risk register is too large to store";
    - storage has no M report;
    - no status changed.
  - **Who may finalise:**
    - `?view=reports&reportGroup=other`: Finalise is disabled, with "Only Report Managers
      can finalise.";
    - `?reportGroup=none`: the "There is no Report Managers group yet." bar shows, and
      Finalise is disabled;
    - `?fixture=no-identity`: Finalise is disabled, with "Report Managers can't be checked
      right now.";
    - <M−4>: no Finalise button, and "Preview only".

  Run. Expected: FAIL.

- [ ] **Step 2:** Implement. Run `npm run test:app && npm run build:check`. Expected: PASS.
- [ ] **Step 3:** Commit `feat(sample): finalise a month, frozen and retry-safe`.

### Task 8: Reopen, and the Locked round trip

**Files:**

- Create: `src/app/reports/reopenMonth.ts`.
- Modify: `src/app/reports/ReportHeader.tsx`.
- Test: `tests/app/finalise.spec.ts`.

**Interfaces:**

- `reopenMonthAsync(db: ProjectDashboardContext, month: string): Promise<void>`. In one scope
  and one save:
  - statuses `where Month eq month and State eq "Locked"` become `"Submitted"`;
  - the report's State becomes `"Reopened"`.

  It throws when there's no report.
- Reopen button: secondary, icon `Undo`, shown when `canReopen(state)`, with the same gating
  and the same `pt-meta` lines as Finalise.
  - `confirm({ title: "Reopen <monthName>?", confirmText: "Reopen", message: "Its statuses unlock and the report shows live data until it is finalised again." })`.
  - Success: toast "<monthName> reopened". Failure: toast error "Could not reopen the month".
  - Then reload.

- [ ] **Step 1: app tests** in `finalise.spec.ts`:
  - **Reopen <M−3>:**
    - toast "<M−3> reopened";
    - the pill reads "Reopened";
    - section 2 now shows the live open projects (Intranet refresh, Vendor audit, both "No
      status submitted"), not "Old intranet";
    - Finalise is offered.
  - **The round trip on <M−1>:**
    1. Finalise <M−1>.
    2. Open Intranet refresh's Status tab, through Projects and the project's title (a
       finalised month has no Submissions card). There's no <M−1> card, and Past months
       shows <M−1> with "Locked". Its panel has no textbox.
    3. Back to Reports, and Reopen <M−1>. Storage status 2 is Submitted.
    4. The Status tab shows an <M−1> card with the pill "Submitted" and a "Back to draft"
       button.
    5. Back on Reports, Finalise <M−1> again. Storage holds exactly one M−1 report and
       exactly 2 ReportProjects for it, so the old rows were replaced.
  - **A failed reopen.** With `failUpdates`, Reopen <M−3> shows "Could not reopen the
    month". The pill still reads "Finalised", and `hasChanges()` is false.
  - **Who may reopen.** `?reportGroup=other` on <M−3>: Reopen is disabled.

  Run. Expected: FAIL.

- [ ] **Step 2:** Implement. Run `npm run test:app && npm run build:check`. Expected: PASS.
- [ ] **Step 3:** Commit `feat(sample): reopen a finalised month`.

### Task 9: Admin — Ensure Report Managers group

**Files:**

- Modify: `src/app/reports/reportManagers.ts`.
- Create: `src/webparts/adminDashboard/components/ReportManagersSetup.tsx`.
- Modify: `src/webparts/adminDashboard/components/AdminDashboard.tsx` (an `identity?` prop;
  the card below the migrations), `src/webparts/adminDashboard/AdminDashboardWebPart.ts`
  (pass `identity`; expose `window.pd.reportManagers = () => ensureReportManagersAsync(identity)`
  for the live script).
- Modify: `tests/app/appFixture.tsx`: `?fixture=admin` renders
  `<SpeelUIProvider ui={fluentV8Adapter}><ReportManagersSetup identity={identity} /></SpeelUIProvider>`
  instead of the app.
- Test: `tests/app/admin.spec.ts` (new).

**Interfaces:**

- `ensureReportManagersAsync(identity: SpeelIdentity): Promise<{ created: boolean; added: boolean }>`:
  1. `getByName`, else `groups.create(REPORT_MANAGERS, { description: "Can finalise and reopen the monthly report." })`;
  2. if `!isMember(group)`, then `groups.addMember(group)` and `identity.saveChangesAsync()`.
- `ReportManagersSetup: React.FC<{ identity: SpeelIdentity | undefined }>`:
  - `<section aria-labelledby>` with h3 "Report Managers" and the text "Report managers can
    finalise and reopen the monthly report. Add other people in the site's group
    settings.";
  - `ui.Button` "Ensure Report Managers group", busy while running;
  - one `role="status"` line with the result:
    - created: "Created the Report Managers group and added you.";
    - added only: "Added you to the Report Managers group.";
    - neither: "The Report Managers group exists and you are in it.";
    - error: "Could not set up the group: <message>";
  - without an identity, the button is disabled, with "Connecting to SharePoint…".

- [ ] **Step 1: app tests** in `admin.spec.ts`:
  - **`?fixture=admin&reportGroup=none`:**
    - the button reads "Created the Report Managers group and added you.";
    - `__identityProvider.calls` holds `createGroup:Report Managers` and one
      `addGroupMember:`;
    - clicking again reads "The Report Managers group exists and you are in it." and
      creates nothing more.
  - **`&reportGroup=other`:** "Added you to the Report Managers group."
  - **Default:** "…exists and you are in it."
  - **`failGroupCreate` with `reportGroup=none`:** "Could not set up the group:".

  Run. Expected: FAIL.

- [ ] **Step 2:** Implement. Run `npm run test:app && npm run build:check`. Expected: PASS.
- [ ] **Step 3:** Commit `feat(sample): Report Managers group setup on the Admin page`.

### Task 10: Showcase, seed, e2e, docs, live check

**Files:**

- Modify: `src/showcase/registry.ts`; `src/webparts/adminDashboard/speel/seed.ts`.
- Create: `tests/reports.spec.ts` (live). Modify: `playwright.config.ts` (add `reports` to the
  anchored e2e regex); `tests/pages/projectDashboard.page.ts` only if a helper is needed.
- Modify:
  - `samples/spfx-sample/README.md`:
    - "Using it": Reports, finalise and reopen, Excel;
    - the Admin page's "Ensure Report Managers group" step;
    - the URL table: `view=reports`, `month=`;
    - the migration list: `AddReports`;
  - `tests/README.md` (fixture switches);
  - the parent spec:
    - coverage rows "JSON shapes" → `MonthlyReport` section columns and
      `ReportProject.Entry`;
    - "Permissions … 'ReportManager' policy gating finalise" → Report Managers membership
      (`groups.isMember`);
    - Delivery 3c gets "3c-i — **done**".

**Interfaces:** registry entries:

| `data-feature`     | Capabilities                                                                                                                                                                                       | Docs                                                                                                                                  |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `reports.month`    | `useUrlState` (replace); `groups.getByName` + `groups.isMember`; `createScope` saves (finalise, reopen); `confirm`, `tasks.run`                                                                    | `speel-react/docs/url-state.md`, `speel-identity/docs/identity.md`, `speel-core/docs/scopes.md`, `speel-react/docs/surfaces.md`       |
| `reports.progress` | no-tracking queries; values computed over loaded rows                                                                                                                                              | `speel-core/docs/querying.md`                                                                                                         |
| `reports.sections` | `@JsonShape`, `@JsonField`, `@MultiJsonField` (frozen sections); `SpeelTable` items mode over a shape; `exportXlsx`                                                                                | `speel-core/docs/shapes.md`, `speel-react/docs/tables.md`, `speel-react/docs/table-export.md`                                         |

- **Seed:** after the statuses, if there's no MonthlyReport for M−2, call
  `finaliseMonthAsync(ctx, M−2, { userId: (await identity.users.me()).Id ?? null })`. That's
  the real path. It leaves M−1 (all submitted) and M (one draft) open.
- **`tests/reports.spec.ts`** (live, Fluent skin):
  1. Admin page: `await pd.reportManagers()`. Expect `created` or `added` to be a boolean,
     and no throw.
  2. Tracker `?view=reports`: <M−2> reads "Finalised". Pick <M−1>: Submissions shows "<n>
     of <n> submitted".
  3. Finalise <M−1>; the pill reads "Finalised".
  4. A project's Status tab shows <M−1> in Past months as "Locked".
  5. Reopen <M−1>; the pill reads "Reopened".
  6. Cleanup, in `finally`, from the admin page through `window.pd.ctx`:
     - delete the M−1 MonthlyReport and its ReportProjects;
     - set any M−1 Locked statuses back to Submitted.

- [ ] **Step 1:** Add the registry entries. Drop one, watch `npm run test:unit` FAIL on the
      integrity test, restore it, and see PASS.
- [ ] **Step 2:** Seed, regex, live spec, READMEs and parent spec. Confirm with
      `npx playwright test --list --project=e2e` that no `tests/app/` file is listed.
- [ ] **Step 3:** Run `build:check`, `test:unit` and `test:app`, then the root `npm run verify`
      and `npm run format:check`. Expected: green. Commit
      `docs(sample): reports showcase entries, seed, README`.
- [ ] **Step 4: live check** (per the stage brief; screenshots under the scratchpad's `3c/`):
  - apply `AddReports`, then seed. `after.pending` is `[]`, and M−2 is Finalised.
  - run the full e2e suite, `tests/reports.spec.ts` included;
  - walk Reports in both skins at 1280 and 1600:
    - an open month with progress;
    - a finalised month;
    - the Finalise confirm;
    - a reopened month;
    - the Admin card;
  - measure that the app width holds and nothing overflows sideways (the five tables at
    894px).

  Fix live findings TDD and re-verify them live. Delete the temporary `zz*smoke.spec.ts`.
