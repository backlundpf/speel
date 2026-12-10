# Project Tracker 3a — risks and mitigations

> Status: **approved** by the owner (2026-12-09). Next: the implementation plan.

Branch `feat/tracker-risks`. Delivery step 3a of
[the tracker design](2026-12-08-project-tracker-app-design.md). That spec holds the rules (the
rating grid, risk IDs, which rows the report takes), and this page does not repeat them. It
builds on the styling pass ([styling design](2026-12-09-tracker-styling-design.md)): the
workspace header, the tabs and the section template. Planning starts once that branch lands.

## Intent

Owners record a project's risks and what is being done about them, and keep both current
through the month. Management sees one register across the portfolio. 3c later freezes both
into report sections 4 and 5. Usable on its own: a team can run its risk register in the
tracker before reporting exists.

**Goals:**

- risks and mitigations per project;
- a portfolio register;
- ratings that can't disagree with likelihood and impact;
- cascade delete with the project.

**Non-goals:**

- Trend (↑↓→): it needs a finalised month, so 3c.
- Report sections, notifications, and customer visibility. Risks are internal-only, and
  stage 4 enforces that.

**Anti-goals:**

- a second place to edit the same risk;
- a rating stored separately from the fields it comes from.

## Decisions (owner)

- Split stage 3 into 3a risks, 3b status, 3c reports, built in that order. No deadline drives
  it.
- **Mitigation Strategy** is a choice with four defaults (Avoid, Reduce, Transfer, Accept)
  plus write-in (`.allowFillIn()`; the form offers "Other" or typing a value). Action Plan is
  the free-text detail.
- **Mitigation Status:** Not started, In progress, Done. "Overdue" is shown, never stored:
  due date passed and not Done.
- **Rating** is computed in the app from Likelihood × Impact (H=3, M=2, L=1; 6–9 High, 3–4
  Medium, 1–2 Low). It is not stored and not a calculated column.

## Calls (mine, correctable)

- **Risk ID** is `R-` plus the Risks list item ID, zero-padded to two digits (R-01, R-112).
  It is portfolio-wide and never reused, because SharePoint never reuses item IDs. It is shown
  everywhere a risk is named, and not stored (nothing to keep in sync).
- **Closing a risk** sets `IsOpen = false` and `ClosedDate` (today, editable). Reopening
  clears ClosedDate. Report section 4 needs "closed during the month", which a flag alone
  can't answer.
- **A risk has a Title** (short, required; what the register and the pack show) and a
  **Description** (note; the full text, shown in the risk panel).
- **Mitigations live inside the risk's panel**, as comments do in the task panel: a compact
  table with add, edit and delete. There is no separate mitigations screen. My Work
  ("mitigations I own", stage 4) is the cross-project view.

## Model (migration `AddRisks`)

| Entity (list)            | Fields                                                                                                                                                                                                |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Risk (Risks)             | Title (required); Description (note); Likelihood and Impact (choice High / Medium / Low, required); Owner (person); IsOpen (bool, default true); ClosedDate (date only); Project (required ManyToOne) |
| Mitigation (Mitigations) | Strategy (choice + fill-in, required); ActionPlan (note, required); Owner (person); DueDate (date only); Status (choice, default Not started); Risk (required ManyToOne)                              |

- Both use decorators, following `Milestone`.
- The `rating(likelihood, impact)` and `mitigationState(m, today)` helpers are pure modules,
  unit-tested, with no runtime speel imports (the unit runner can't load `@speel/core`).
- Risk validation: ClosedDate is required when IsOpen is false, and cleared when it is true.

## Screens

**Workspace Risks tab** (`?tab=risks`, between Milestones and Files):

- Uses the section template: toolbar with New risk, an Open/All toggle (default Open), and
  search.
- Table columns:
  - ID;
  - Title (opens the panel);
  - Rating (badge, with High in the danger token, icon and text);
  - Likelihood and Impact;
  - Owner (Persona);
  - Mitigations, a count with the overdue ones flagged;
  - Open/Closed.
- Sorted by rating (highest first), then ID.
- Row actions: edit, delete ("Delete risk?" removes its mitigations too).

**Risk panel:**

- The header shows the ID and title, the rating badge, and Edit, Close/Reopen and More.
- The body shows the risk form in view mode, then a "Mitigations" section: a compact table
  (Strategy, Action plan, Owner, Due, Status with Overdue shown) with add, edit and delete.
- Saves follow the same failure rules as the rest of the app: through scopes for deletes, and
  the form rollback for edits.

**Portfolio Risks page** (`?view=risks`, top nav "Projects | Risks", which the styling pass
restores now that there are two screens):

- A register of open risks on open projects (Planning, Active, On Hold). It uses the same
  `SpeelEntityTable` with saved and shared views as Projects (a views key of its own), Excel
  export, print, and grouping by project or owner.
- Columns: ID, Title, Project (link to its workspace Risks tab), Rating, Owner, Mitigations,
  and Next mitigation due.
- Clicking a risk opens the same risk panel.

**Workspace Overview:** a "Top risks" card in the right column, showing the three
highest-rated open risks (or "No open risks") with a link to the Risks tab.

**Cascade:** `deleteProjectAsync` deletes bottom up, in three saves on one scope: comments
and mitigations; then tasks, milestones, risks and files; then the project. SharePoint batches
are not transactional, so a child that fails keeps its parent (no orphans), and deleting again
finishes the job.

## Showcase and docs

- New `data-feature` marks with registry entries: `risks.table`, `risk.panel`,
  `risks.register`, `overview.topRisks`.
- Seed: two or three risks per demo project across the ratings, each with one or two
  mitigations (one overdue, one with a written-in strategy).
- The app README's "Using it" section and URL table gain Risks.

## Verification

- Unit: the rating grid (all 9 cells and their bands), `mitigationState` (Overdue boundary on
  the due date itself), and the risk ID format.
- App (offline):
  - create a risk, then edit it;
  - close a risk (ClosedDate required; it leaves the Open view);
  - add a mitigation with a written-in strategy;
  - an overdue mitigation is flagged;
  - deleting a risk removes its mitigations;
  - project delete cascades to risks and mitigations, and a failing child keeps the project;
  - the register lists open risks only, across projects;
  - the Top risks card;
  - URL and history behaviour for the new tab and view.
- Live: apply `AddRisks`, seed, run e2e, and walk through creating, mitigating, closing and
  registering risks (the serve starts only with the owner's OK).

## Left to the builder

- Persona and badge reuse from the styling pass's shared components.
- Exact column widths.
- The empty-state wording.
- How the panel's mitigations table reloads after a change.
