# Project Tracker 3b — monthly status

> Status: **approved** by the owner (2026-12-09; the calls were agreed before it was
> written). Planned after 3a ships.

Branch `feat/tracker-status`, after 3a. Delivery step 3b of
[the tracker design](2026-12-08-project-tracker-app-design.md). That spec holds the reporting
cycle and its rules (one status per project per month, % Complete suggested from tasks, the
seven report sections), and this page does not repeat them. It builds on the styling pass and
on 3a.

## Intent

Each project's owner writes a short monthly status: a RAG, a key update, progress, issues and
next steps. The tracker pre-fills what it already knows, so writing one takes minutes. 3c
collects the submitted statuses into the pack and locks them. Usable on its own: the team sees
each project's latest reported state in the workspace and the portfolio before reporting
exists.

**Goals:**

- a status per project per month, Draft → Submitted;
- quick to write: numbers pre-filled, last month's rolling text carried forward;
- the reported RAG becomes the app's health signal.

**Non-goals:**

- locking and finalising (3c);
- hiding drafts from customers (stage 4: unique permissions on drafts);
- "statuses I owe" (My Work, stage 4);
- reminders.

**Anti-goals:**

- records created by merely looking;
- stale text resubmitted by accident;
- RAG shown by colour alone.

## Decisions (owner)

- 3a, then 3b, then 3c.
- **When a new month's status is started:**
  - **Issues/blockers** and **Next steps** are copied from the project's latest earlier status,
    if there is one;
  - **Key update** and **Progress this month** start blank;
  - **% Complete** starts at the suggestion;
  - **RAG** starts unset (required to submit).

## Calls (mine, correctable)

- **Anyone on the team** can start, edit and submit any project's status. The parent spec
  rules out per-project edit restrictions.
- **A submitted status** stays editable, and can go back to Draft, until 3c locks its month.
- **The open month.** The Status tab opens on the current calendar month. The previous month
  also stays open for statuses until 3c finalises it, so a status can be written in the first
  days of the next month.
  - Before 3c exists, both months are open.
  - The tab offers "Start <Month>'s status" for each open month that has none.
- **Starting is an explicit button.** Opening the tab never creates a record.
- **RAG values are Green, Yellow and Red,** matching the pack's G/Y/R. They show as a badge
  with icon and text (the styling pass's badge), never colour alone.
- **Month is stored as `YYYY-MM` text.** Uniqueness is checked by the app before creating (a
  query for the project and month). A unique constraint over two columns would need new
  migration support for one rule.
- **Numbers.**
  - Tasks done (of total) and milestones hit this month (actual date in the month) are
    computed live, and shown beside the form as context. They are not stored.
  - The suggested % Complete is written into the field when the status is started; the owner
    may change it.
  - 3c freezes whatever is submitted.
- **Health.** The workspace header badge, the Overview and the portfolio Health column show the
  latest **submitted** status's RAG, with its month ("Yellow · Nov"). With no submitted status
  they fall back to the schedule-derived health, labelled as such. A draft never changes
  health.

## Model (migration `AddStatuses`)

ProjectStatus (ProjectStatuses), using decorators:

| Field           | Type                                                                         |
| --------------- | ---------------------------------------------------------------------------- |
| Project         | required ManyToOne                                                           |
| Month           | text `YYYY-MM`, required; validated format                                   |
| Rag             | choice Green / Yellow / Red; required to submit                              |
| PercentComplete | number 0–100                                                                 |
| KeyUpdate       | text, one line; required to submit                                           |
| Progress        | note                                                                         |
| Issues          | note                                                                         |
| NextSteps       | note                                                                         |
| State           | choice Draft / Submitted / Locked; default Draft. Locked is reserved for 3c. |

- Title is set to "<Project> — <Month>", so the list reads well in SharePoint.
- The pure helpers are unit-tested, with no runtime speel imports:
  - `monthKey(date)`;
  - `openMonths(today, finalised)`;
  - `suggestPercent(tasks)` (done estimate-hours ÷ total; task count when no estimates);
  - `carryForward(previous)`.

## Screens

**Workspace Status tab** (`?tab=status`, after Risks):

- **Open months.** For each open month, newest first, a card.
  - If no status exists: "Start <Month> status", with a one-line explanation of what gets
    pre-filled.
  - If one exists: the status form, edited in place, with a context strip beside it: tasks
    done n of m, milestones hit, and the suggested %.
  - Draft shows **Submit**, which runs the submit validation (RAG and Key update required).
    Submitted shows **Back to draft**.
- **Past months.** A table: Month, RAG badge, %, Key update, State. A row opens the status
  read-only in a panel.

**Workspace header and Overview:**

- The health badge follows the health rule above.
- The Overview gains a "Latest status" card in its right column: RAG, month, Key update, and
  a link to the Status tab.

**Portfolio:**

- The Health column follows the health rule.
- A "Status" column shows this open month's state (None / Draft / Submitted), so managers can
  see who still owes one.

**Cascade:** `deleteProjectAsync` adds the project's statuses to its first save.

## Showcase and docs

- New marks: `status.month`, `status.history`, `overview.latestStatus`.
- Registry entries for them.
- Seed: one or two past submitted months per demo project, plus a draft for the current month
  on one project.
- The README's "Using it" section and URL table gain Status.

## Verification

- **Unit:**
  - `monthKey` and `openMonths`, including the year boundary and a finalised previous month;
  - `suggestPercent`: estimates, no estimates, and no tasks;
  - `carryForward`: with and without a previous status.
- **App (offline):**
  - starting a status pre-fills it correctly (carried text; blank Key update and Progress;
    suggested %);
  - Submit is blocked without RAG or Key update;
  - Submit, then Back to draft;
  - a second start for the same month is impossible (the button is gone; a race is caught by
    the pre-create check);
  - health follows the latest submitted RAG, falling back to schedule health; a draft doesn't
    change it;
  - the portfolio Status column;
  - the cascade;
  - URL and history behaviour for the tab.
- **Live:** apply `AddStatuses`, seed, run e2e, and walk through start, edit, submit and back
  to draft, checking health in the header and the portfolio. The serve starts only with the
  owner's OK.

## Left to the builder

- The card and context-strip layout within the styling system.
- Whether the past-months panel reuses the status form in view mode.
- Exact copy for the start button's explanation.
