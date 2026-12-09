# Project Tracker 3c — monthly reports

> Status: **working draft** (2026-12-09). Written on calls delegated by the owner and not yet
> reviewed by them. Before planning, walk the owner through it, chiefly: the split snapshot
> storage, finalise/reopen and the Report Managers group, the print window, and the size note
> (3c-i / 3c-ii). The parent spec's MonthlyReport and ReportProject rows follow this draft
> and change with it.

Branch `feat/tracker-reports`, after 3b. Delivery step 3c of
[the tracker design](2026-12-08-project-tracker-app-design.md). That spec defines the pack's
seven sections, which rows each one takes, the cycle, and the rules (rating, trend, open
projects, missing statuses). This page does not repeat them; it settles how they are built. It
builds on the styling pass, 3a (risks) and 3b (statuses).

## Intent

A report manager produces the monthly management pack from the tracker:

- see who has submitted;
- preview the pack live;
- finalise the month, which freezes all seven sections and locks its statuses;
- print the frozen pack to PDF.

A finalised month never changes when the data does. Reopening and finalising again replaces
it.

**Goals:**

- one function computes the pack, used for both the live preview and the frozen snapshot;
- finalise and reopen are safe to retry;
- a print layout that paginates properly from inside SharePoint;
- section tables export to Excel.

**Non-goals:**

- Word or PowerPoint output;
- emailing the pack;
- customer access (stage 4; Reports is internal-only);
- editing the frozen pack.

**Anti-goals:**

- a finalised pack that renders anything live;
- a half-finalised month that looks finished;
- printing SharePoint's chrome.

## Decisions (owner)

- 3a, then 3b, then 3c.
- The owner delegated the remaining calls ("go with your recommendations unless there's a real
  blocker"). Everything below is a call, and correctable.

## Calls

**One builder.** `buildReport(input, month, previous)` is a pure function that returns a
`ReportSnapshot`:

- `{ version: 1, month, generatedAt, sections: { summary, projects, risks, mitigations,
milestones, tasks } }`;
- `input` is plain rows (projects, statuses, risks, mitigations, milestones, tasks), already
  loaded;
- `previous` is the previous finalised snapshot, or null, and is used for risk trend.

The live preview calls it over current data; finalise calls it and stores the result. The
print view only ever renders a `ReportSnapshot`, so preview and print share one renderer.
`version` lets a later layout keep rendering old months.

**Storage: the snapshot is split across columns and rows, not one JSON field.** A Json shape
lives in one Note column with an unguarded ~64k-character ceiling (`speel-core`
`docs/shapes.md`). A pack with every open project's progress, issues and next steps can exceed
that. Storing the snapshot as a file would need speel APIs that don't exist yet (reading a
file's content back, replacing a file's content).

| Entity (list)                  | Fields                                                                                                                                                                                                                                               |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MonthlyReport (MonthlyReports) | Title (`Report <YYYY-MM>`); Month (`YYYY-MM`, one per month); State (Finalising / Finalised / Reopened); FinalisedBy (person); FinalisedAt; one Json field per section: `Summary` (1), `Risks` (4), `Mitigations` (5), `Milestones` (6), `Tasks` (7) |
| ReportProject (ReportProjects) | Report (ManyToOne); ProjectId (number, not a lookup: a deleted project must not break a frozen report); `Entry` (Json): the project's section-2 row and section-3 page together                                                                      |

- This supersedes the parent spec's single `Snapshot` field; the parent spec's data-model row
  is updated to match.
- Before saving, the app checks each column's serialized length against a 60,000-character
  budget. Over budget, finalise stops before writing anything and names the section. That
  only happens with hundreds of risks.

**Finalise** (report managers only):

1. Build the snapshot from freshly loaded data, not the cache.
2. Save 1, through a scope:
   - upsert the month's MonthlyReport with `State = Finalising` and the section columns;
   - replace its ReportProject rows (delete the old ones, add the new ones);
   - set the month's **Submitted** statuses to `Locked`.
3. Save 2: set `State = Finalised`, with FinalisedBy and FinalisedAt.

A failure anywhere leaves `Finalising`, which every screen shows as "Finalise did not
complete", with a Finalise again button. Finalise is idempotent: it rebuilds and overwrites.
Drafts are neither included nor locked, per the parent spec.

**Reopen** (report managers only): the month's Locked statuses go back to Submitted and the
report becomes `Reopened`. The old snapshot stays until a new finalise overwrites it, but a
Reopened month is shown as a live preview, not the stale snapshot.

**Locked statuses** are read-only in the app (3b's form honours `State = Locked`). The lock is
app-enforced, as the parent spec says: the team is trusted.

**Open months** (feeding 3b's rule): a month stays open for statuses until its report is
`Finalised`. 3b's `openMonths(today, finalised)` gets its finalised set from MonthlyReports.

**Report Managers.**

- The Admin web part gets "Ensure Report Managers group": `identity.groups.create` if the group
  is missing, plus adding the current user.
- The app asks `identity.groups.isMember("Report Managers")` once per session.
- Non-members see Finalise and Reopen disabled, with "Only Report Managers can finalise".
- If the group doesn't exist, the Reports screen says so and points to Admin.

**Trend.** Each risk in section 4 compares its rating with the same risk ID in the previous
finalised snapshot: ↑, ↓, →, or "New". With no previous finalised month the column shows "—".
It is stored in the snapshot, so a frozen month keeps its trend.

**Months offered:**

- every month that has a MonthlyReport;
- the open months;
- the previous six calendar months, as preview only.

The default is the newest open month.

**Print** opens a new browser window (on a user click, so popup blockers allow it):

- its own minimal document: plain semantic HTML and one print stylesheet, with no Fluent or
  shadcn components and no SharePoint chrome;
- rendered with React 17 `createPortal` into that window;
- A4 portrait, with a page break before each section and before each section-3 project page,
  and table headers that repeat across pages;
- a toolbar (hidden when printing) with "Print / Save as PDF" and the month and state.

A finalised month renders its snapshot; any other month renders a live preview, watermarked
"Draft preview — not finalised".

**Excel.** The Reports screen shows sections 2 and 4–7 as `SpeelTable`s (items mode, over
snapshot or preview rows) with their built-in Excel export. Sections 1 and 3 are not tabular,
and print only.

## Screens

**Reports** (`?view=reports&month=YYYY-MM`; top nav "Projects | Risks | Reports"):

- **Header:** a month picker, the state badge (Open / Finalising / Finalised / Reopened), and
  the actions Preview / Print, Finalise, Reopen.
- **Submission progress:** open projects with their status state for the month (Submitted /
  Draft / None), a count ("9 of 12 submitted"), and links to each project's Status tab.
  Finalising with missing statuses asks for confirmation, listing them; they appear in
  sections 2 and 3 as "No status submitted".
- **Sections:** tabs or anchored cards for sections 1–7. Section 1 shows as summary tiles;
  the others are tables with export, rendered from the snapshot or the preview.

## Showcase and docs

- New marks: `reports.month`, `reports.progress`, `reports.sections`, `report.print`. Registry
  entries cover Json shapes and `MultiJsonField`, scopes, identity group membership, and
  items-mode tables with export.
- Seed: one finalised past month (built by the real finalise path from the seeded statuses)
  and one open month with partial submissions.
- README: Reports in "Using it", and the Report Managers setup step on the Admin page.
- Parent spec: the data-model row for MonthlyReport and ReportProject.

## Verification

- **Unit, `buildReport`:**
  - each section's row rules (open projects only; risks closed in the month shown as Closed;
    the section-6 window; upcoming tasks next month);
  - section-1 counts against sections 2, 4 and 6;
  - trend (up, down, same, new, and no previous month);
  - a missing status renders as "No status submitted";
  - a deleted project in a previous snapshot is not an error;
  - the size budget check.
- **App (offline):**
  - submission progress;
  - finalise locks Submitted statuses only, and leaves drafts;
  - a finalised month renders from its snapshot after the live data changes;
  - reopen unlocks, and finalise again replaces the snapshot;
  - a write failure during finalise leaves "Finalise did not complete", and retrying succeeds;
  - non-members see the actions disabled;
  - the print window opens with every section and page break (checked through its DOM);
  - Excel export is offered on the table sections.
- **Live:**
  - ensure the group;
  - finalise a seeded month;
  - print to PDF (check pagination and that no SharePoint chrome shows);
  - reopen and finalise again;
  - e2e.

  The serve starts only with the owner's OK.

## Left to the builder

- Section card versus tab layout on the Reports screen.
- The print stylesheet's typography (it follows the styling pass's ramp, in print units).
- Whether ReportProject rows are written in one scope save or chunked.
- How the month picker lists months.

## Size note

This is the biggest stage-3 step. If its plan runs past about ten tasks, split the print
window into its own branch (3c-ii) after the Reports screen and finalise/reopen (3c-i).
