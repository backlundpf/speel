# Project tracker app — design

Date: 2026-12-08
Status: approved 2026-12-08

## Intent

`samples/spfx-sample` today is a gallery: one web part stacking demo panels (projects table,
grouped panel, programs, artifacts, fix-wave and modal-sizing demos) plus an admin web part
with migrations, seed data and `window.pd` console actions. Several speel capabilities have no
UI at all (Tasks and TaskComments are modelled but never rendered; table views, export, user
settings, identity permissions, site groups, scopes, JSON shapes, clone, IndexedDB caching).

Turn it into a real project tracker that a team uses every day — tracking projects, tasks,
milestones, risks and artifacts across client and internal work — and that produces the
monthly management report pack. **Usability comes first.** The app must stand on its own; the
speel showcase is a hidden layer over it, not the point of any screen.

The second purpose remains: every speel capability is exercised by a real feature, and each
feature can be traced back to the capabilities it uses.

## Goals

- A usable tracker: My Work, portfolio, project workspace (overview, task board, milestones,
  risks, files, status, team), portfolio risk register, monthly reporting.
- Monthly reporting that matches the pack the team submits today (seven sections, below),
  printed to PDF from a print layout, with each month frozen once finalised.
- Customer read-only access to their own projects, enforced by SharePoint permissions.
- A hidden showcase layer mapping features to speel capabilities, with the skin toggle,
  co-located in one removable module.
- Every speel capability reachable from a real feature (coverage table below).

## Non-goals

- Time logging / timesheets (Budget and task Cost stay as fields; no hours ledger).
- Email or Teams notifications (needs Power Automate; out of scope).
- Offline editing. "Offline" means instant reloads from the IndexedDB cache.
- Generating Word/PowerPoint files. The report is a print layout; "Save as PDF" is the export.
- Sprints, dependencies between tasks, Gantt charts.
- Per-project edit restrictions inside the team.

## Anti-goals

- Screens that exist to demo speel rather than to do a job. A capability with no natural home
  in the app goes to the Lab web part, not into the app.
- The app importing from the showcase module. Removing showcase must be a folder delete plus
  one line, with no dangling references.
- Speel or skin vocabulary visible to an ordinary user when the showcase layer is off.
- Workarounds in app code for gaps in speel. A gap found while building is fixed in speel on
  the branch when it is in scope, and filed as an issue when it is separate work.
- Naming any real customer, organization or tenant anywhere (public repo rule). Seed data uses
  `contoso`-style fictional names.

## Users and access

| Who             | SharePoint group                                   | Can                                                       |
| --------------- | -------------------------------------------------- | --------------------------------------------------------- |
| Team members    | the site's Members group by default (configurable) | create and edit every project and all its records         |
| Report managers | a dedicated small group, "Report Managers"         | everything team members can, plus finalise/reopen a month |
| Customer users  | one group per customer, created with the Customer  | read their own projects, read-only                        |

**Customer users see:** their projects; a project's Overview, Milestones, Tasks (without
comments), Files, and Status entries once submitted. **They never see:** My Work, Reports, the
portfolio Risks page, risks and mitigations, task comments, draft statuses, other customers'
anything. The app hides those surfaces for them; SharePoint permissions are what actually keep
the data away.

**Permission layout (chosen approach):** one folder per customer in each customer-visible
list (Projects, Tasks, Milestones, ProjectArtifacts, ProjectStatuses). Inheritance is broken
once on each customer folder: the team group keeps its access and the customer's group gets
Read. Items inherit from their folder. Internal projects (no customer) live at the list root,
which only the team can read. Internal-only lists (Risks, Mitigations, TaskComments,
MonthlyReports, ReportProjects) never grant customer access. Customer groups also get Read on the app page.

Draft statuses must not be visible to the customer even though they belong to a customer
project. _Call:_ a draft is created in the customer folder with its own unique permissions
(team only); submitting resets inheritance so it inherits the folder's customer Read. This
avoids moving items, and is a natural use of the reconcile engine.

**Supporting reads customers need (call):** their projects' lookups must resolve, so —
Tags: Read for all customer groups (non-sensitive). Programs: placed in customer folders like
Projects. Customers: each Customer row gets unique permissions granting its own group Read.
Identity's shared-views list: Read. User-settings list: customers may write their own
settings, so the folder/item rules identity already applies there must admit them (verify while
building; a gap is a speel fix).

**Customer users are accounts in the organization's own tenant** (not guests), so the
ordinary people search finds them and `groups.addMember` needs no invitation step.

**Customers have full field visibility on their projects.** Nothing on Project, Tasks,
Milestones, artifacts or submitted statuses is hidden from the owning customer, so no
internal-only side lists are needed; item/folder permissions are the whole story.

**Projects never change customer.** The customer is set at creation and read-only afterwards
(the form disables it in edit mode), so items never move between customer folders and no
item-move API is needed.

## Monthly reporting

The pack management receives today, and where each section comes from:

| #   | Section                                                                                                          | Source                                                         |
| --- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| 1   | Executive summary: active projects; on track / at risk / off track counts; open high risks; milestones completed | computed for the month, frozen on finalise                     |
| 2   | Project summaries (open projects): Project, Owner, Status (G/Y/R), % Complete, Key Update                        | each project's status for the month                            |
| 3   | Project detail, one page per open project: Objective, Progress This Month, Issues/Blockers, Next Steps           | Project.Objective + the month's status                         |
| 4   | Risk register: ID (R-01), Description, Likelihood (H/M/L), Impact (H/M/L), Rating, Owner, Trend                  | Risks, frozen on finalise                                      |
| 5   | Mitigation strategies (row per mitigation): Risk ID, Strategy, Action Plan, Owner, Due Date, Status              | Mitigations, frozen on finalise                                |
| 6   | Significant milestones: Milestone, Project, Planned Date, Actual/Forecast, Status                                | Milestones flagged significant, frozen                         |
| 7   | Upcoming tasks                                                                                                   | open tasks due in the following month on open projects, frozen |

**Cycle.**

1. During the month, each project owner opens the Status tab. The month's status form opens
   pre-filled with numbers (tasks done, milestones hit, a suggested % Complete) and the owner
   sets G/Y/R, Key Update, Progress This Month, Issues/Blockers, Next Steps. Draft → Submitted.
2. The Reports screen shows, for a chosen month, which open projects have submitted.
3. A report manager finalises the month. Finalising writes one MonthlyReport row (with a
   child row per project; see the 3c design for why the snapshot is split) holding a
   frozen snapshot (JSON) of **all seven sections** — including each project's Title, Owner
   and Objective as they stood — and locks that month's submitted statuses. Later edits to
   anything never change a finalised month; the finalised print layout renders only from the
   snapshot. _Call:_ finalising is allowed with projects missing a submitted status — the
   Reports screen warns and lists them, and they appear in sections 2 and 3 as "No status
   submitted". Drafts are not included and not locked. _Call:_ the lock is app-enforced
   (statuses read-only in the app once locked); the team is trusted, so no permission change
   on finalise.
4. The print layout renders the frozen report (or a live preview before finalising): one page
   per section where it fits, a page break before each project detail page. "Print → Save as
   PDF" produces the pack. Tables also export to Excel.
5. A report manager can reopen a finalised month, which unlocks its statuses; finalising again
   replaces the snapshot.

**Rules (calls made in design, correctable):**

- Risk Rating = Likelihood × Impact on a 3×3 grid (H=3, M=2, L=1): 6–9 High, 3–4 Medium, 1–2
  Low. "Open high risks" = open risks rated High.
- Risk Trend (↑ ↓ →) compares each risk's rating with the previous finalised month's snapshot;
  a risk absent last month shows as new. Trend is meaningful from the second finalised month.
- Risk IDs (R-01, R-02, …) are portfolio-wide, assigned on create, never reused.
- A risk can have several mitigations.
- "Milestones completed" (section 1) = significant milestones whose actual date falls in the
  month, consistent with section 6.
- Section 4 rows: open risks on open projects, plus risks closed during the month (shown as
  Closed, so management sees the closure). Section 5: every mitigation of a section-4 risk,
  any status.
- Section 6 rows: significant milestones on open projects that were completed in the month,
  are overdue, or are planned/forecast within the next three months.
- % Complete is suggested from tasks (done estimate-hours ÷ total estimate-hours; task count
  when no estimates) and the owner may override it.
- "Active projects" / "open projects" = Status Planning, Active or On Hold.
- One status per project per month; the month is a calendar month.

## Data model

Existing entities stay and are extended; new ones are added through migrations (the existing
`speel-migrations` workflow — each step a migration, snapshot committed).

| Entity (list)                               | State        | Key fields / relationships                                                                                                                                   | Customer-visible    |
| ------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------- |
| Customer (Customers)                        | extend       | + Group (SiteGroup nav)                                                                                                                                      | —                   |
| Programs                                    | keep         | Customer, OwnedProjects                                                                                                                                      | —                   |
| Project (Projects)                          | extend       | + Objective; + Customer (direct nav, optional — empty = internal project, read-only after create); entity validation: Program's customer must match          | yes (folder)        |
| Tasks                                       | extend       | + AssignedTo (person); Status drives the board                                                                                                               | yes (folder)        |
| TaskComment (TaskComments)                  | keep         | Task                                                                                                                                                         | no                  |
| ProjectArtifact (ProjectArtifacts, library) | keep         | Project                                                                                                                                                      | yes (folder)        |
| Milestone (Milestones)                      | new          | Project, PlannedDate, ForecastDate, ActualDate, Status, Significant                                                                                          | yes (folder)        |
| Risk (Risks)                                | new          | Project, Description, Likelihood, Impact, Owner, IsOpen, ClosedDate; Rating and ID (R-nn) computed                                                           | no                  |
| Mitigation (Mitigations)                    | new          | Risk, Strategy, ActionPlan, Owner, DueDate, Status                                                                                                           | no                  |
| ProjectStatus (ProjectStatuses)             | new          | Project, Month, Rag, PercentComplete, KeyUpdate, Progress, Issues, NextSteps, State (Draft/Submitted/Locked)                                                 | yes, once submitted |
| MonthlyReport (MonthlyReports)              | new          | Month, State (Finalising/Finalised/Reopened), FinalisedBy/At, one Json field per section (Summary, Risks, Mitigations, Milestones, Tasks); see the 3c design | no                  |
| ReportProject (ReportProjects)              | new          | Report, ProjectId (plain number), Entry (Json: the project's section 2 row + section 3 page)                                                                 | no                  |
| UserSetting, SharedTableView                | via identity | table views and preferences                                                                                                                                  | —                   |

Decorators vs fluent: the sample already demonstrates both. New entities use decorators;
Project stays fluent. Builder decides per entity, keeping both styles represented.

The Project form's existing validation showcase (Title regex, conditional Budget, Category
codec, Program create-by-form, Tags create-by-display-field) stays — it is real behaviour.

## App structure (chosen approach)

**One app web part on a full-page app page.** All screens live in one web part with in-app
navigation; the URL carries the place (`?view=project&project=12&tab=tasks`) via
`useUrlState`, so links share and Back works. The data context and cache stay warm across
screens.

Three web parts in the one SPFx solution:

| Web part                                     | Purpose                                                                                                                         | Ships standalone?          |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| Project Tracker (replaces Project Dashboard) | the app                                                                                                                         | yes                        |
| Admin                                        | migrations manager, seed data, reference lists (Customers, Programs, Tags), customer folder/group provisioning, conformance     | yes                        |
| Lab                                          | edge-case and regression demos that are not app features (today's FixWaveDemo, ModalSizingDemo, and similar); the live-test bed | no — removed with showcase |

### Screens

- **My Work** (home): my overdue and due-soon tasks, mitigations I own, statuses I owe this
  month. Hidden for customer users.
- **Projects**: portfolio table — saved and shared views, grouping, filters/search, Excel
  export, health indicator. New project, optionally from a template (copies an existing
  project's tasks and milestones, dates shifted).
- **Project workspace**, tabs: Overview (a summary: about, details, progress, next
  milestones, team; editing opens the project form in a panel) · Tasks (board ⇄ list; drag a card
  to change status; task detail with comments) · Milestones · Risks (with mitigations) · Files
  (artifact library, folders) · Status (this month's form, past months) · Team.
  _Call:_ Team is read-only: the project's internal people (owner, reviewers, task
  assignees) and the customer group's members. Customer-group membership is managed on Admin's
  Customers screen by site owners; customer groups are owned by the site Owners group.
- **Risks**: portfolio risk register across all projects. Hidden for customer users.
- **Reports**: pick a month, submission progress, finalise/reopen, open print layout. Hidden
  for customer users.

Customer users land on Projects (theirs only) and see the workspace read-only with the
customer-visible tabs.

### Skins

The app renders through the speel UI adapter (`useSpeelUI`) wherever a control exists, so the
skin toggle still swaps everything. App-specific components (navigation shell, task board,
print layout) compose adapter primitives plus their own layout CSS and must look right in both
skins. The print layout is deliberately skin-independent: black on white, print CSS.

Fluent v8 is the default skin; shadcn is reachable only through the showcase layer.

## Showcase layer (chosen approach)

Everything lives in `src/showcase/`:

- **Registry**: feature id → speel capabilities (APIs named) → docs page link. One entry per
  marked area.
- **Overlay**: when on, a small badge sits on each marked area; clicking it opens a side panel
  with the capabilities and docs links. The panel also holds the skin picker.
- **Lab web part** lives beside it (or under it) so standalone removal takes both.

**Dependency direction.** The app never imports from `src/showcase/`. The app exposes one
optional extension point with a no-op default — a context (plus a skin slot on the app shell)
— and the web part entry is the only file that plugs showcase in. App screens mark areas with
plain `data-feature="portfolio.views"` attributes that the registry keys on; with showcase
removed they are inert markup. Removal = delete the folder (and Lab), remove one line, remove
the Lab entry from the solution manifest.

**Turning it on:** `?showcase=1` or a keyboard shortcut. Off by default; when off there is no
visible trace and the default skin is used.

A check that the app tree does not import from `showcase/` belongs in the sample's build or
lint (builder's choice of mechanism).

## Speel capability coverage

Each capability's real home. The Lab holds only what has none.

| Capability                                                                                               | Where it lives                                                                                                             |
| -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Modeling: fluent + decorators, every field type, codecs, conditional required/enabled, entity validation | Project, Tasks, new entities                                                                                               |
| Querying, includes/thenInclude, paging                                                                   | Projects, My Work, workspace tabs, report assembly                                                                         |
| Saving, change tracking, recycle                                                                         | everywhere; board drag = tracked status change                                                                             |
| Relationships, fixup, inverse collections                                                                | Project ↔ tasks/milestones/risks; Risk ↔ mitigations                                                                       |
| Files & folders, `ensureFoldersAsync`, `inFolder`                                                        | Files tab; customer folders in every customer-visible list                                                                 |
| Entities: clone/serialize                                                                                | New project from template                                                                                                  |
| Scopes                                                                                                   | finalise month (snapshot + status locks commit as one scope, independent of other pending edits)                           |
| JSON shapes                                                                                              | MonthlyReport's section columns (`@JsonField`/`@MultiJsonField`) and `ReportProject.Entry`                                 |
| Selection options, create-in-selection                                                                   | Program/Tags on the project form; owners and assignees                                                                     |
| Caching (IndexedDB, change feed)                                                                         | Projects and tasks load instantly on return                                                                                |
| Identity: current user, groups, create group, membership                                                 | My Work; Customer → group; Team tab; Admin provisioning                                                                    |
| Permissions: break/grant on folders, reconcile engine, policies, `AuthorizationService`                  | customer folder provisioning; Report Managers membership (`groups.isMember`) gating finalise; customer-user surface hiding |
| User settings                                                                                            | per-user preferences (default landing screen, board vs list) and table views                                               |
| react: forms, sections, fields, document form                                                            | Overview, status form, task detail, upload                                                                                 |
| react: tables, columns, filtering/search, grouping, export, print, views                                 | Projects, Risks, report tables                                                                                             |
| react: surfaces, feedback (toasts, tasks, confirm)                                                       | throughout                                                                                                                 |
| react: URL state                                                                                         | app navigation                                                                                                             |
| react: skins                                                                                             | showcase layer only                                                                                                        |
| migrations + migrations UI                                                                               | Admin                                                                                                                      |

## Delivery

Several branches, one after another, each its own spec→plan cycle against this design:

1. App shell, navigation, showcase layer + Lab (existing demos move there), Projects portfolio
   — **done** (#138)
2. Project workspace: Overview, Tasks board/list + comments, Milestones, Files — **done**
   (#140)
   - 2a. Styling pass (app): a layout system for stages 1–2, before more screens build on it.
     See [the styling design](2026-12-09-tracker-styling-design.md). — **done** (#141)
   - 2b. `@speel/react` polish found by the styling review: table row height and alignment,
     view-mode labels, the modal footer separator, empty-table chrome, `aria-pressed`.
     Separate PR with a changeset. [Design](2026-12-14-react-polish-design.md). — **done**
3. Risks + mitigations, Status entries, Reports (finalise, snapshot, print layout), split into
   three branches built in order. The three designs ride on `feat/tracker-risks`:
   - 3a. Risks and mitigations — [design](2026-12-09-tracker-3a-risks-design.md), approved.
     — **done** (#143)
   - 3b. Monthly status — [design](2026-12-09-tracker-3b-status-design.md), approved.
     — **done** (#144)
   - 3c. Reports — [design](2026-12-09-tracker-3c-reports-design.md), approved. — **done**
     - 3c-i. Reports screen, finalise and reopen — **done**
     - 3c-ii. Print layout — **done**

4. Access: customer groups and folders, customer read-only experience, My Work
5. Templates, preferences, caching polish

Each branch keeps the sample building (`heft build`) and moves the Playwright specs that touch
it; specs for Lab demos move with the demos. Live verification on the SharePoint test site, with
the serve started only after asking.

### Speel gaps

The app may use Fluent v8 components directly where `@speel/react`'s adapter has no primitive.
Each such use is listed here, to be folded into the adapter (both skins) at a later stage:

| Primitive                   | Used for                                              | Interim                             |
| --------------------------- | ----------------------------------------------------- | ----------------------------------- |
| NavTabs (Fluent `Pivot`)    | workspace sections; app nav once My Work ships        | Fluent Pivot in both skins          |
| Avatar / Persona            | owner, assignees, team, comments                      | Fluent Persona in both skins        |
| Badge                       | status pill, health badge, counts                     | app-level component on theme tokens |
| Icon (Fluent `FontIcon`)    | health glyphs, rating bands, file types, empty states | Fluent icon font in both skins      |
| Skeleton (Fluent `Shimmer`) | loading states that keep the layout                   | Fluent Shimmer, or `ui.Spinner`     |

As built by the styling pass (2026-12-09): Pivot (`ProjectWorkspace`), Persona (`PersonaName`)
and FontIcon (`HealthBadge`, `FilesTab`, since 3a `RatingBadge`, and since 3b `RagBadge`) are
the only direct Fluent imports under `src/app/`; Badge is app CSS (`.pt-pill`, `.pt-health`,
`.pt-rating`, `.pt-rag`, `.pt-count`); Shimmer is not used — loading states use `ui.Spinner`.
The shadcn skin's `iconFor` map gained the Fluent names the app and the table pass (`More`,
`ExcelDocument`, `Print`, `Add`, `GroupList`, `GridViewMedium`, `BulletedList`, `OpenPane`, and
in 3a `Completed`, `Undo`), authored in `registry/` and synced into the sample.

3a (risks) found two gaps outside the adapter: a field's `defaultValue` is applied by nothing
yet (backlundpf/speel#142), so `Risk.IsOpen` and `Mitigation.Status` default in their field
initializers; and core's `FakeStorageProvider` joins no person `expand`, so the app loads
owners with `include`, which both providers honour.

3c-i (reports) needed one `@speel/react` change: `SpeelTable` read its `of`'s key
unconditionally, and a JSON shape has none, so a table over a shape crashed. It now keys shape
rows by `getRowKey`, else by position, and its props accept a shape class (a changeset rides
the branch). No new direct Fluent imports: the report's badges reuse `RagBadge`,
`RatingBadge` and `HealthBadge`.

3c-ii (print) needed one more: a section's Excel export sat in `SpeelTable`'s own toolbar, a
row of its own above the column headers, and the table's handle could not name the file
without the prop that adds that row. The handle's `exportCsv`, `exportXlsx` and `print` now
take the props' options (a changeset rides the branch), so the export sits on the section
heading's row. The print window itself uses no adapter, skin or Fluent at all: plain elements
and one stylesheet, the same from either skin.

## Constraints

- SPFx 1.22, React 17, Fluent v8 as SharePoint's shared singleton; no second Fluent runtime.
- Public repo: no consumer names anywhere; fictional seed data.
- Sample is not in the core test gate; `heft build` is its gate, plus the sample's Playwright
  suites.
- Schema changes only through migrations.
- Changesets: sample-only changes need `npx changeset --empty` when a PR touches `packages/`;
  speel fixes found along the way carry real changesets and docs deltas.

## Left to the builder

- Task board implementation (no speel board component exists; compose adapter primitives).
- How the "no imports from showcase" rule is enforced.
- Exact showcase shortcut, badge styling, registry format.
- Navigation shell layout.
