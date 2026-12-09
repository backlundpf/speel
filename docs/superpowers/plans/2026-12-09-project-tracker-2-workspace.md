# Project tracker, branch 2: project workspace — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Opening a project opens its workspace: Overview (the project form, inline), Tasks
(board ⇄ list, task detail with comments), Milestones and Files.

**Architecture:** The workspace lives inside the Projects screen. When the route names a
project, `ProjectsScreen` renders `ProjectWorkspace` in place of the portfolio, and `?tab=`
picks the section. Each tab owns its data (a `SpeelEntityTable` with a `query`, or the board's
own load). Every destructive or optimistic write runs in its own `db.createScope()`, so a
failure never leaves changes pending on the shared context. The board is app code: plain
layout CSS plus adapter primitives, with HTML5 drag and drop and a keyboard-reachable "Move"
menu.

**Tech Stack:** SPFx 1.22 (heft), React 17, Fluent v8, `@speel/*` via file: links, Playwright
(`unit` and offline `app` projects; live `e2e`).

**Spec:** `docs/superpowers/specs/2026-12-08-project-tracker-app-design.md`. This plan is
Delivery step 2. Stage 1's plan is `2026-12-08-project-tracker-1-shell-portfolio.md`.

## Global Constraints

- Public repo: no consumer names; fictional seed data only (`contoso`-style).
- `src/app/**` must not import from `src/showcase/**` (the unit boundary test enforces it).
- Every app control renders through `useSpeelUI()` or speel components, so the skin swap
  reaches it. App layout CSS (board columns, cards) must look right in both skins.
- Showcase off by default; when it's off, no speel vocabulary is visible.
- Schema changes only via `npm run migrations:add <Name>` (sample dir); snapshot committed.
- Sample gate after every task: `npm --prefix samples/spfx-sample run build:check`, plus
  `test:unit` and `test:app`.
- Never start the SPFx serve or the live e2e suite without asking the user first.
- Stage files by name; never `git add -A`.
- A gap found in speel is fixed in speel on this branch when in scope (real changeset + docs
  delta), never worked around in app code.

## Scope calls (from the spec's Delivery split)

- **In:**
  - Project.Objective.
  - Tasks.AssignedTo.
  - The Milestone entity.
  - The workspace with Overview, Tasks, Milestones and Files.
  - Deleting a project takes its tasks, comments, milestones and files with it.
- **Deferred to stage 3:** the Risks and Status tabs.
- **Deferred to stage 4:**
  - the Team tab;
  - the Project.Customer nav and the Program/customer validation, since both only matter
    with customer folders;
  - hiding comments from customer users;
  - customer-folder placement of files.
- **Deferred to stage 5:** "board vs list" as a saved preference. Here it's a URL parameter.
- **Not built:**
  - a shareable link to one task;
  - task ordering inside a board column beyond due date then title.

## Review Focus

1. **Failed board move.** A drag or "Move" whose save fails puts the card back in its old
   column, says so, and leaves nothing pending on the shared context. Task 5 test.
2. **History.** Opening a project adds one Back step (Back returns to the portfolio).
   Switching tabs adds none. A dropped bad link (`?project=999`, `?project=abc`) adds none,
   so Back never loops into the bad URL. Task 2 tests.
3. **Bad tab.** `?project=1&tab=bogus`, or a tab with no project, opens Overview or the
   portfolio, never a blank screen. Task 2 unit and app tests.
4. **Empty comment.** A whitespace-only comment can't be posted, and a failed post keeps the
   typed text. Task 4 test.
5. **Cascade delete.** Deleting a project removes its children. A delete that fails removes
   nothing and leaves nothing pending. Task 3 test.

---

### Task 1: Model — Objective, AssignedTo, Milestone; fixture data

**Files:**

- Modify: `samples/spfx-sample/src/entities/Project.ts` and
  `src/speel/ProjectDashboardContext.ts`.
  - Add `Objective: string | null`: `.isNote().hasDisplayName("Objective")`, plain text, not
    rich.
- Modify: `src/entities/Tasks.ts`.
  - Add
    `@ManyToOne(() => Principal, { foreignKey: "AssignedToId", displayName: "Assigned to" })`
    `AssignedTo`, plus `AssignedToId: number | null`.
- Create: `src/entities/Milestone.ts` (decorators).
  - `@Entity({ list: "Milestones" })`.
  - `Title`: required, maxLength 120, displayName "Milestone".
  - `Status`: choice `MILESTONE_STATUSES = ["Planned", "On Track", "At Risk", "Complete"]`,
    required.
  - `PlannedDate`: required, `displayFormat: "DateOnly"`.
  - `ForecastDate`: `DateOnly`.
  - `ActualDate`: `DateOnly`, `required: (c) => c.values.Status === "Complete"`.
  - `Significant`: boolean, displayName "Significant (reported)".
  - `@ManyToOne(() => Project, { foreignKey: "ProjectId", displayName: "Project", required: true })`
    `Project`.
- Modify: `src/speel/ProjectDashboardContext.ts`: add `public milestones = this.set(Milestone);`.
- Create: the migration via `npm run migrations:add AddWorkspace` (migration file +
  `prev-snapshot`; `index.ts` and `model-snapshot.json` updated by the CLI).
- Modify: `tests/app/appFixture.tsx`, the seeds below.

**Interfaces:**

- Produces: `Milestone`, `MILESTONE_STATUSES`, `TASK_STATUSES` (exported from `Tasks.ts`:
  `["To Do", "In Progress", "Blocked", "Done"] as const`, reused by the decorator's
  `options`), and `type TaskStatus = (typeof TASK_STATUSES)[number]`. Also `Tasks.AssignedTo` / `AssignedToId` and `Project.Objective`.
- Fixture seeds, relied on by every later task's tests:
  - Principal `{ Id: 7, Title: "Avery Park", LoginName: "i:0#.f|membership|avery@contoso.com", PrincipalType: 1 }`
    on the storage provider (`seedPrincipal`), alongside the identity seed already there.
  - **Intranet refresh** (Id 1): Objective "Replace the intranet home page".
    - Tasks: "Draft wireframes" (Done), "Build home page" (In Progress, AssignedToId 7, due
      +5 days), "Content audit" (To Do, due −2 days), "Accessibility review" (Blocked).
    - Comment on "Build home page": Body "Header is done", AuthorId 7, `Created` = −1 day.
    - Milestones: "Design sign-off" (Complete, planned −10, actual −9, significant) and
      "Go live" (Planned, planned +25, significant).
    - Artifact: Title "Brief", `FileLeafRef` "brief.docx", `FileDirRef` and `FileRef` under
      `/sites/x/ProjectArtifacts/Specs`. Seed through `seedRow` on the `ProjectArtifacts`
      title handle.
  - **Vendor audit** (Id 2): one task "Collect contracts" (To Do).
  - `FlakyProvider` gains `failUpdates` and `failInserts`, beside `failDeletes`. Each
    rejects a batch containing an op of that `kind` (`"update"` or `"insert"`), with
    "Simulated network failure".

- [ ] **Step 1:** Make the entity and context changes, then run
      `npm run migrations:add AddWorkspace` from `samples/spfx-sample`.
      Expected: a migration that creates `Milestones` with its fields, adds `Objective` to
      Projects and `AssignedTo` to Tasks, and drops nothing. Read it and confirm that
      before going on.
- [ ] **Step 2:** Add the fixture seeds, `failUpdates` and `failInserts`.
- [ ] **Step 3:** Run `npm run build:check && npm run test:unit && npm run test:app`.
      Expected: all green; the stage 1 suites are unaffected by the seeds.
- [ ] **Step 4:** Commit `feat(sample): workspace model — Objective, task assignee, milestones`.

### Task 2: Workspace route, frame and Overview

**Files:**

- Modify: `src/app/route.ts` and `src/app/useAppRoute.ts`.
- Modify: `src/app/AppShell.tsx`, so its invalid-project drop uses `{ replace: true }`.
- Create:
  - `src/app/workspace/ProjectWorkspace.tsx`
  - `src/app/workspace/OverviewTab.tsx`
- Modify: `src/app/projects/ProjectsScreen.tsx` and `src/app/projects/projectForm.ts`.
- Test:
  - `tests/unit/route.spec.ts`
  - `tests/app/workspace.spec.ts` (new)
  - `tests/app/projects.spec.ts`
  - `tests/app/showcase.spec.ts`
  - `tests/surfaces.spec.ts`
  - `tests/pages/projectDashboard.page.ts`

**Interfaces:**

- `route.ts`:
  - `export type WorkspaceTab = "overview" | "tasks" | "milestones" | "files"`
  - `export const WORKSPACE_TABS: readonly { tab: WorkspaceTab; label: string }[]`, in that
    order; labels "Overview", "Tasks", "Milestones", "Files".
  - `AppRoute.tab` becomes `WorkspaceTab | undefined`. It's `undefined` exactly when
    `project` is; otherwise an unknown or absent tab reads as `"overview"`.
- `useAppRoute()`:
  - Returns `[AppRoute, (next: Partial<AppRoute>, opts?: { replace?: boolean }) => void]`.
  - `project` uses `urlNumber({ history: "push" })`; `view` stays push; `tab` stays replace.
  - `"overview"` is written as absent.
  - `opts.replace` writes through a second `useUrlState` whose codecs are all replace-mode.
    `useUrlState` pushes whenever any key in a change is push-mode, so a single hook can't
    replace a project change.
- `ProjectWorkspace: React.FC<{ projectId: number }>`.
  - Loads with `db.set(Project).findAsync(projectId)`. While loading it shows
    `ui.Spinner` with label "Loading project…".
  - A missing project: `navigate({ project: undefined }, { replace: true })`.
  - A failed load: toast "Could not open project", then the same replace.
  - Header:
    - `ui.Link` "All projects", which navigates `{ project: undefined }` (push);
    - `<h2>` the title, or "(Untitled project)";
    - Status · Health label (`HEALTH_LABEL[projectHealth(p, today)]`) · Owner title.
  - Then `<nav aria-label="Project sections" data-feature="workspace.sections">` holding one
    `ui.Button` per tab: the current one `appearance: "primary"` with
    `ariaCurrent: "page"`, the others `"subtle"`. These are the main nav's semantics, not
    ARIA tabs, because each section is a URL.
  - Then the tab body: Overview here; the others are placeholders until Tasks 4–7.
- `OverviewTab: React.FC<{ project: Project; onSaved: () => void }>`.
  - `<SpeelForm entity={project} mode="view" allowEdit sections={PROJECT_SECTIONS} onSaved=…>`
    inside `data-feature="workspace.overview"`.
  - `onSaved` toasts "Project saved" and bumps a version in the workspace, so the header
    re-renders.
- `PROJECT_SECTIONS`: Basics becomes
  `["Title", "Objective", "Status", "Priority", "DueDate"]`.
- `ProjectsScreen`:
  - With `route.project` set, it renders `<ProjectWorkspace projectId=… key={projectId} />`
    and nothing else.
  - The title link's click and the View row action both call
    `navigate({ project: id, tab: undefined })`. The modal view and the mount-only deep-link
    effect are removed.
  - Edit, Delete and New project are unchanged. The "Upload file" row action is removed;
    the Files tab owns uploads.

- [ ] **Step 1: unit tests** in `route.spec.ts`:
  - `{view:null, project:3, tab:null}` gives `tab: "overview"`;
  - `tab:"bogus"` with project 3 gives `"overview"`;
  - `tab:"tasks"` with project 3 gives `"tasks"`;
  - `tab:"tasks"` with no project gives `tab: undefined`.

  Run `npm run test:unit`. Expected: FAIL. Then implement `route.ts` and go to GREEN.

- [ ] **Step 2: app tests** in `workspace.spec.ts`:
  - `?project=1` shows heading "Intranet refresh", a nav "Project sections" whose "Overview"
    has `aria-current="page"`, and the Objective text.
  - Clicking "Tasks" updates the URL to `tab=tasks`, and `history.length` is unchanged.
  - From the portfolio, clicking "Intranet refresh" increases `history.length` by 1, and
    `page.goBack()` shows the portfolio table.
  - `?project=1&tab=bogus` shows Overview current.
  - In Overview, Edit, change Title to "Intranet refresh 2", then Save: toast "Project
    saved", and the heading reads "Intranet refresh 2".
  - In `projects.spec.ts`:
    - `?project=999`: the URL drops `project`, and `history.length` equals its value
      straight after `openApp`.
    - The "a link to a project opens it" test now expects the heading, not a dialog.
    - The bad-id loop still passes.
  - In `showcase.spec.ts`, the shadcn link test expects
    `.speel-shadcn h2:has-text("Intranet refresh")`.

  Run `npm run test:app`. Expected: the new and changed tests FAIL.

- [ ] **Step 3:** Implement `useAppRoute`, `ProjectWorkspace`, `OverviewTab`, the
      `ProjectsScreen` changes and the `AppShell` replace. Run `npm run test:app`.
      Expected: all PASS.
- [ ] **Step 4: live spec update** (not run here).
  - `surfaces.spec.ts`: the "View" block becomes "Open the workspace": click the title link,
    expect the `h2` with the title and the "Project sections" nav, click "All projects", and
    expect the title link again.
  - Add page-object helpers `workspaceHeading(title)` and `allProjectsLink()`.
- [ ] **Step 5:** Run `build:check`, then commit
      `feat(sample): project workspace with Overview; opening a project is a page, not a dialog`.

### Task 3: Shared delete, and a project delete that takes its records

**Files:**

- Create:
  - `src/app/shared/useConfirmDelete.ts`
  - `src/app/projects/deleteProject.ts`
- Modify: `ProjectsScreen.tsx` (`removeProject` moves onto both).
- Test: `tests/app/projects.spec.ts`.

**Interfaces:**

- `useConfirmDelete(): (req: { title: string; message: string; label: string; run: (scope: DbContext) => Promise<void>; done: string }) => Promise<boolean>`.
  - It asks with
    `confirm({ title, message, confirmText: "Delete", destructive: true })`.
  - It runs `run(db.createScope())`, then `scope.saveChangesAsync()`, inside
    `tasks.run(…, { label, blocking: true })`.
  - Success: toasts `done` and resolves `true`. Failure: toasts the error with title
    "Delete failed" and resolves `false`. Cancel resolves `false`.
- `deleteProjectAsync(scope: DbContext, projectId: number): Promise<void>` stages the removal
  of:
  - the project;
  - its Tasks and those tasks' TaskComments (`TaskId.in(taskIds)`, skipped when there are
    no tasks);
  - its Milestones;
  - its ProjectArtifacts.

  Children are found by `where((x) => x.ProjectId.eq(projectId))`. If `ProjectId` isn't
  filterable, use `x.Project.Id.eq(projectId)` and ledger the ruling. It does not save; the
  hook does.

- Confirm copy:
  - title "Delete project?" (unchanged, the tests depend on it);
  - message: `"<Title>" and its tasks, milestones and files go to the site recycle bin.`;
  - done "Project deleted".

- [ ] **Step 1: app tests.**
  - Deleting "Intranet refresh" leaves no row pointing at it. In `page.evaluate`, read
    `__ctx.tasks`, `__ctx.milestones`, `__ctx.taskComments` and `__ctx.artifacts` with
    `toArrayAsync()` and filter in JS: no task or milestone with `ProjectId` 1, no comment
    on a seeded Intranet task id, no artifact with `ProjectId` 1.
  - The existing failed-delete test, plus: with `failDeletes`, all four children are still
    present.

  Run `npm run test:app`. Expected: the cascade test FAILS.

- [ ] **Step 2:** Implement both. Run `npm run test:app`. Expected: PASS.
- [ ] **Step 3:** Commit `feat(sample): deleting a project takes its records with it`.

### Task 4: Tasks list, task form, task detail with comments

**Files:**

- Modify: `src/app/projects/health.ts`.
- Create:
  - `src/app/workspace/tasks/taskForm.ts`
  - `src/app/workspace/tasks/TasksTab.tsx`
  - `src/app/workspace/tasks/TaskList.tsx`
  - `src/app/workspace/tasks/TaskDetailPanel.tsx`
  - `src/app/workspace/tasks/TaskComments.tsx`
- Test: `tests/unit/health.spec.ts`, `tests/app/tasks.spec.ts` (new).

**Interfaces:**

- `health.ts`:
  - `export function dueState(due: Date | null, done: boolean, today: Date): Health`
    carries the existing rules: done → "done"; no date → "none"; before today → "late";
    within 14 days → "due-soon"; else "on-track".
  - `projectHealth` becomes `dueState(p.DueDate, p.Status === "Complete", today)`.
- `TASK_SECTIONS: FormSection[]`:
  - Basics: `["Title", "Status", "AssignedTo", "DueDate"]`;
  - Effort: `["EstimateHours", "IsBillable", "Cost"]`;
  - Details: `["Details", "Labels", "Tags"]`.

  Project isn't listed; it is preset.

- `TasksTab: React.FC<{ project: Project }>`.
  - URL param `tasks` via `useUrlState({ tasks: urlString() })`: `"list"` shows `TaskList`,
    and anything else shows the board (Task 5; until then the list).
  - It has a "New task" primary button, and a layout switch of two `ui.Button`s, "Board" and
    "List", the current one with `ariaCurrent: "true"`.
  - New task: `showForm({ surface: "panel", title: "New task", entity: draft, mode: "create", sections: TASK_SECTIONS })`,
    where `draft` is `Object.assign(new Tasks(), { Project: project, ProjectId: project.Id, Status: "To Do" })`.
    On submit: toast "Task created" and reload.
- `TaskList`:
  - `SpeelEntityTable of={Tasks}` with
    `query={(s) => s.where((t) => t.ProjectId.eq(id)).orderBy((t) => t.DueDate, "asc")}`.
  - Columns: Title (a `ui.Link` opening the detail), Status, AssignedTo, DueDate, a Due
    column (`HEALTH_LABEL[dueState(...)]`, see Task 5), EstimateHours.
  - Search, and `exportXlsx` with prefix "tasks".
  - Row actions: view (detail), edit (`showForm` panel, edit mode, toast "Task saved"),
    delete (`useConfirmDelete`: "Delete task?", the task and its comments, done "Task
    deleted").
  - Marked with `data-feature="tasks.list"`.
- `TaskDetailPanel: React.FC<{ task: Tasks | null; onClose: () => void; onChanged: () => void }>`.
  - `<SpeelPanel open={task !== null} title={task.Title} …>` with children:
    - `<SpeelForm entity={task} mode="view" allowEdit sections={TASK_SECTIONS} onSaved={onChanged} />`;
    - then `<TaskComments taskId=… />`.
  - Marked with `data-feature="task.detail"`.
- `TaskComments: React.FC<{ taskId: number }>`.
  - Loads `db.set(TaskComment).where((c) => c.TaskId.eq(taskId)).include((c) => c.Author).toArrayAsync()`,
    sorted by `Created` ascending; a comment without `Created` (just posted) sorts last.
  - Renders `<h3>Comments</h3>` and `<ol aria-label="Comments">`. Each item shows the
    author's Title or "Unknown", the date `toLocaleString()` or "Just now", and the body as
    plain text (`white-space: pre-wrap`).
  - Input `ui.TextInput` (multiline, label "Add a comment") and a button "Post comment",
    disabled while `value.trim() === ""`.
  - Posting goes through a scope: add `TaskComment { Body: value.trim(), TaskId }`, then
    save.
    - Success: clear, reload, toast "Comment posted".
    - Failure: keep the text, toast error with title "Could not post comment".
  - With no comments: "No comments yet."

- [ ] **Step 0:** In `health.spec.ts`, port the existing health cases to `dueState`, and
      add one: `dueState(null, false, today)` is "none". Run `npm run test:unit`.
      Expected: FAIL. Implement it, and make `projectHealth` delegate. Expected: all PASS,
      the existing `projectHealth` tests included.
- [ ] **Step 1: app tests** (`?project=1&tab=tasks&tasks=list`):
  - the list shows all four Intranet tasks and not "Collect contracts";
  - New task "Write release notes", then save: toast "Task created", and the row appears;
  - opening "Build home page" shows a panel with the form and the comment "Header is done"
    by "Avery Park";
  - "Post comment" is disabled for `"   "`;
  - posting "Ship Friday" lists it and clears the input;
  - with `failInserts`, a failed post keeps "Ship Friday" in the input and shows "Could not
    post comment";
  - deleting "Content audit" after confirming removes the row.

  Run. Expected: FAIL.

- [ ] **Step 2:** Implement. Run `npm run test:app`. Expected: PASS.
- [ ] **Step 3:** Commit `feat(sample): tasks list and task detail with comments`.

### Task 5: Task board

**Files:**

- Create:
  - `src/app/workspace/tasks/board.ts`
  - `src/app/workspace/tasks/TaskBoard.tsx`
  - `src/app/workspace/tasks/moveTask.ts`
- Test: `tests/unit/board.spec.ts` (new), `tests/app/tasks.spec.ts`.

**Interfaces:**

- Consumes: `dueState` and `HEALTH_LABEL` (Task 4); `TASK_STATUSES` and `TaskStatus`
  (Task 1).
- `board.ts`:
  `export function boardColumns(tasks: readonly Tasks[]): { status: TaskStatus; tasks: Tasks[] }[]`.
  - One column per `TASK_STATUSES` entry, in order, empty ones included.
  - A task with a null or unknown Status goes to "To Do".
  - Within a column: DueDate ascending, undated last, then Title (`localeCompare`).
- `moveTaskAsync(db: DbContext, taskId: number, status: TaskStatus): Promise<void>`:
  scope, `findAsync`, set `Status`, `saveChangesAsync`. Throws if the task is gone.
- `TaskBoard: React.FC<{ projectId: number; reloadKey: number; onOpen: (t: Tasks) => void }>`.
  - Loads `where ProjectId eq … include AssignedTo`, and keeps the tasks in state.
  - Renders `data-feature="tasks.board"`: a CSS grid of four `<section aria-label="<Status>">`
    columns, each with `<h3>` "<Status> (<n>)".
  - Each card is a `<div role="group" aria-label=<title>>` with `draggable`. It holds:
    - the title as `ui.Link` (`onOpen`);
    - the assignee and due date, with "Late" when `dueState` says late;
    - `ui.Menu` behind a `ui.IconButton` (iconName "MoveToFolder", ariaLabel "Move task").
      Its items are the four statuses, the current one `checked` and `disabled`.
  - Drag: `dataTransfer.setData("text/plain", String(id))`. A column handles `onDragOver`
    (`preventDefault`, highlight) and `onDrop` (move).
  - Move is optimistic: update state, then `moveTaskAsync`. On failure, put the old status
    back and toast error, title "Could not move task".

- [ ] **Step 1: unit tests** for `boardColumns`:
  - four columns in order with an empty "Blocked";
  - a null-Status task lands in "To Do";
  - ordering: dated before undated, then by title.

  Run `npm run test:unit`. Expected: FAIL.

- [ ] **Step 2:** Implement `board.ts`. Run `npm run test:unit`.
      Expected: PASS.
- [ ] **Step 3: app tests** (`?project=1&tab=tasks`):
  - the "In Progress" column contains "Build home page";
  - "Content audit" shows "Late";
  - `dragTo` "Content audit" onto "In Progress" moves it, and the column heading reads
    "In Progress (2)";
  - the Move menu "Done" on "Accessibility review" moves it;
  - with `failUpdates`, a move snaps back, shows "Could not move task", and
    `__ctx.changeTracker.hasChanges()` is false;
  - the "List" button sets `tasks=list` and shows the table.

  Run. Expected: FAIL. Implement `TaskBoard` and `moveTask`, and wire the board in
  `TasksTab`. Run. Expected: PASS.

- [ ] **Step 4:** Commit `feat(sample): task board with drag and keyboard moves`.

### Task 6: Milestones tab

**Files:**

- Create:
  - `src/app/workspace/MilestonesTab.tsx`
  - `src/app/workspace/milestoneForm.ts`
- Test: `tests/app/milestones.spec.ts` (new).

**Interfaces:**

- `MILESTONE_SECTIONS`: one section with
  `["Title", "Status", "PlannedDate", "ForecastDate", "ActualDate", "Significant"]`.
- `MilestonesTab: React.FC<{ project: Project }>`, marked `data-feature="milestones.table"`.
  - A "New milestone" button: panel, create, draft with Project, ProjectId and
    `Status: "Planned"`; toast "Milestone created".
  - `SpeelEntityTable of={Milestone}` with
    `query: where ProjectId eq … orderBy PlannedDate asc`.
  - Columns: Title, Status, PlannedDate, ForecastDate, ActualDate, Significant, and Health,
    computed as `HEALTH_LABEL[dueState(m.ForecastDate ?? m.PlannedDate, m.Status === "Complete", today)]`.
  - Row actions:
    - edit (toast "Milestone saved");
    - delete ("Delete milestone?", done "Milestone deleted").

- [ ] **Step 1: app tests:**
  - both seeded milestones are listed, with "Design sign-off" first;
  - creating with Status "Complete" and no Actual date is refused (the field is required),
    then adding the date saves;
  - deleting "Go live" removes it.

  Run. Expected: FAIL.

- [ ] **Step 2:** Implement and wire the tab. Run. Expected: PASS.
- [ ] **Step 3:** Commit `feat(sample): milestones tab`.

### Task 7: Files tab

**Files:**

- Create:
  - `src/app/workspace/FilesTab.tsx`
  - `src/app/workspace/folders.ts`
- Test: `tests/unit/folders.spec.ts` (new), `tests/app/files.spec.ts` (new).

**Interfaces:**

- `relativeFolder(fileDirRef: string | null, library = "ProjectArtifacts"): string`. It
  returns the path below the library root:
  - `/sites/x/ProjectArtifacts/Specs/2026` → `"Specs/2026"`;
  - the root itself, or null → `""`.

  The tab shows `""` as "(top level)".

- `FilesTab: React.FC<{ project: Project }>`, marked `data-feature="files.library"`.
  - Button "Upload file":
    - `showDocumentForm({ surface: "modal", title: "Upload file", entity: draft, mode: "create" })`,
      with `draft` carrying Project and ProjectId;
    - the existing Folder input places it;
    - toast "File uploaded".
  - `SpeelEntityTable of={ProjectArtifact}` with
    `query: where ProjectId eq … orderBy FileDirRef asc`.
  - Columns:
    - Title;
    - File (a `ui.Link` to `FileRef`, `target="_blank"`, text `FileLeafRef`);
    - Folder (`relativeFolder`);
    - Modified.
  - Row actions:
    - edit properties (`showDocumentForm`, edit mode, toast "File saved");
    - delete ("Delete file?", done "File deleted").

- [ ] **Step 1: unit tests** for `relativeFolder`: the three cases above, plus a library name
      that's a prefix of a folder name (`/ProjectArtifactsOld/x` → returned unchanged, not
      stripped). Expected: FAIL, then implement, then PASS.
- [ ] **Step 2: app tests:**
  - "Brief" is listed with Folder "Specs" and a link named "brief.docx";
  - Upload with a `setInputFiles` buffer `notes.txt` and Title "Notes" lists "Notes";
  - delete "Brief" after confirming removes it.

  Expected: FAIL, then implement, then PASS. If the fake can't take an upload through the
  document form, that's a speel testing gap: fix it in `@speel/core/testing` with a
  changeset, per Global Constraints.

- [ ] **Step 3:** Commit `feat(sample): files tab`.

### Task 8: Showcase entries, seed data, docs, live check

**Files:**

- Modify:
  - `src/showcase/registry.ts`
  - `src/webparts/adminDashboard/speel/seed.ts`
  - `samples/spfx-sample/README.md`
- Test: the existing `tests/unit/showcase.spec.ts` (each `data-feature` needs an entry).

**Interfaces:** registry entries, with docs paths from `packages/*/docs`:

| `data-feature`       | Capabilities                                                                | Docs                                                             |
| -------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `workspace.sections` | `useUrlState` push/replace                                                  | `speel-react/docs/url-state.md`                                  |
| `workspace.overview` | `SpeelForm` inline view→edit; `findAsync`                                   | `speel-react/docs/forms.md`, `speel-core/docs/querying.md`       |
| `tasks.board`        | `where`/`include`; `createScope` tracked update; adapter `Menu`             | `speel-core/docs/scopes.md`, `speel-core/docs/saving.md`         |
| `tasks.list`         | `SpeelEntityTable` `query`, export; `@ManyToOne` to `Principal`             | `speel-react/docs/tables.md`, `speel-core/docs/relationships.md` |
| `task.detail`        | `SpeelPanel` content variant; `SpeelForm`; `include(Author)`; scoped insert | `speel-react/docs/surfaces.md`, `speel-core/docs/loading.md`     |
| `milestones.table`   | decorator entity; conditional `required`                                    | `speel-core/docs/modeling.md`                                    |
| `files.library`      | `SpeelDocument`; `showDocumentForm`; `FileDirRef` folder placement          | `speel-core/docs/files.md`, `speel-react/docs/forms.md`          |

- [ ] **Step 1:**
  - Add the entries; `npm run test:unit` must pass. Before that, temporarily drop one entry
    and watch the integrity test FAIL.
  - Extend `seed.ts`:
    - give each seeded project an Objective;
    - add 3–5 tasks (some assigned to the first seeded member);
    - add two milestones (one significant).
  - README:
    - workspace screens;
    - the new `AddWorkspace` migration;
    - the `?tab=` and `tasks=` URL parameters;
    - live spec changes.
- [ ] **Step 2:** Run `build:check`, `test:unit` and `test:app`, then the root
      `npm run verify` and `npm run format:check`. Commit
      `docs(sample): workspace showcase entries, seed data, README`.
- [ ] **Step 3: live check** (ask the user before starting the serve).
  - Apply `AddWorkspace` from the Admin page.
  - Run `PW_E2E=1 npx playwright test --project e2e`. Expected: all green, the updated
    `surfaces.spec` included.
  - A manual pass over:
    - the Overview edit;
    - a board drag;
    - a comment post;
    - a file upload;
    - a milestone with Complete status;
    - the `?showcase=1` badges on the new areas.
