# Project Tracker — styling pass (app)

Branch `feat/tracker-styling`. An interlude between delivery steps 2 and 3 of
[the tracker design](2026-12-08-project-tracker-app-design.md). App-only: changes to
`@speel/react` go in a follow-up branch (below).

## Intent

The owner's verdict on the stage 1–2 screens: the content is right, but there is "too much
white space and not enough structure". This pass gives the app a layout system: a frame that
uses the page, a workspace header, tabbed sections, surfaces, and one visual rule for actions
versus navigation. Later stages (Risks, Status, Reports, My Work) build on it, which is why it
comes before stage 3.

**Goals:** fill the SharePoint column, including full-bleed sections. Make where-am-I,
what-is-this and what-can-I-do readable at a glance. Look right in both skins and native to
Microsoft 365.

**Non-goals:** new features, except the Overview summary, which replaces a screen; library
changes; dark-mode work beyond using theme tokens.

**Anti-goals:** a foreign theme that fights SharePoint's chrome; decoration that adds rows;
breaking keyboard or screen-reader paths that work today (board moves, section navigation,
focus after actions).

## Approaches

1. **Two branches (chosen).** This app branch now; a small `@speel/react` polish PR after it:
   - table rows vertically centred and about 42px tall;
   - muted 12px labels for read-mode form fields, with the section rule colour taken from the
     theme;
   - a separator above a modal's footer while the body scrolls;
   - no search box or "0 items" on an empty table;
   - `aria-pressed` on toggled icon buttons.

   Those change every speel consumer's look, so they get their own review and changeset.

2. One branch for both: rejected, because it mixes consumer-visible library changes into an
   app review and holds them up.

## Decisions (owner)

- **Overview becomes a summary page.** Editing moves to an "Edit project" button in the
  workspace header, which opens the existing project form in a panel (the portfolio's flow).
- **The web part supports full bleed** (`supportsFullBleed` in its manifest) and must look
  right at any width from about 720px up.
- **Direct Fluent v8 components are allowed in the app** where the speel adapter has no
  primitive. Each one is logged as a speel gap (see the tracker design's Speel gaps).
- **Two branches,** app styling first.

## Calls (mine, from the design review)

- **Health.** The header badge and the portfolio column show the schedule-derived health
  (today's `projectHealth`). Stage 3 switches them to the latest reported RAG.
- **Board.** The four statuses stay fixed. No collapsed Done lane, no WIP limits.
- **App nav.** Hidden while Projects is the only screen; it returns with My Work.

## Root cause to fix first

The app root sizes to its content instead of the column. Nothing in the app sets a width:
`ProjectDashboard.module.scss` has `overflow:hidden; padding:1em`. The effect is in both
directions:

- The Overview form's `auto-fit` grid collapses to one ~340px column.
- Wide tables push the app past the column and get clipped: the portfolio's Health,
  Description and row actions are off-screen.

Find the ancestor whose width differs from the column's (DevTools on the live page), then give
the root `width:100%; min-width:0; box-sizing:border-box`, and remove the 1em padding so the
app lines up with the page's other web parts. In a full-bleed section, the content region gets
24–32px side padding.

## Layout system

**Width.**

- No inner max-width.
- Tables and boards fill the width (`width="100%"` on every `SpeelEntityTable`).
- Prose (Objective, Description, comments) is capped at 72ch.
- One breakpoint, at a container width of 720px: two-column regions stack.

**Spacing.** 4 / 8 / 12 / 16 / 24 / 32, and nothing else.

- 4: a label to its value.
- 8: inside a control group.
- 12: dense card padding (board cards).
- 16: standard card padding, gaps between cards, from the tab bar to its content.
- 24: between page regions.

**Type** (Fluent ramp, Segoe UI):

| Role                               | Size / weight                       |
| ---------------------------------- | ----------------------------------- |
| App name                           | 16/600                              |
| Project or page title (h2)         | 24/600                              |
| Card or region title (h3)          | 16/600                              |
| Board lane title                   | 14/600, with its count at 12        |
| Body                               | 14/20                               |
| Meta, view-mode labels, timestamps | 12/16 in the muted-foreground token |

Never use `opacity` for secondary text.

**Tokens.** App code uses only these variables:

`--background --foreground --card --card-foreground --muted --muted-foreground --border --primary --ring --success --warning --danger`

- **Fluent skin.** `ProjectDashboardWebPart.onThemeChanged` sets them on the web part's
  element from the SharePoint theme:

  | Variable                 | Theme value                        |
  | ------------------------ | ---------------------------------- |
  | `--card`, `--background` | `bodyBackground`                   |
  | `--foreground`           | `bodyText`                         |
  | `--muted`                | `neutralLighter`                   |
  | `--muted-foreground`     | `neutralSecondary`                 |
  | `--border`               | `neutralLight`                     |
  | `--primary`, `--ring`    | `themePrimary`                     |
  | `--danger`               | `errorText`                        |
  | `--success`              | `green`                            |
  | `--warning`              | `orangeLighter`, with neutral text |

- **shadcn skin.** `src/styles/speel-shadcn.css` is rescoped from `:root`/`.dark` to
  `.speel-shadcn`/`.speel-shadcn.dark`. Today its variables leak into the Fluent skin. Confirm
  that shadcn portals mount inside `.speel-shadcn`.

**Actions vs navigation (one rule).**

- A filled primary button is only the single main action of a view: New project, New task, New
  milestone, Upload file, Save.
- Where-am-I is always an underline tab.
- How-am-I-looking-at-it (Board/List) is a pair of toggled icon buttons.

**Surfaces.**

- Cards: `--card` background, 1px `--border`, radius 4, padding 16, no shadow.
- Board lanes: `--muted`, radius 4, no border.
- A table is never wrapped in a card; its header rule is its edge.
- Panels and modals are the only elevated surfaces.

**Section template** (the portfolio and every workspace section):

- One toolbar row in `SpeelEntityTable`'s `toolbar` slot: the main action and the view or
  grouping controls on the left, filters, search and icons on the right.
- 16px gap.
- The content.
- A footer only when there are rows.

## Screens

**App header (`AppShell`).**

- One 40px row: the app name as a heading (16/600) and a bottom border in `--border`.
- The top nav is hidden while there is one screen.

**Workspace header (`ProjectWorkspace`).**

- A breadcrumb (`Projects ›` link), replacing "All projects".
- A title row:
  - the title, h2 24/600;
  - a status pill: `--muted` background, 1px `--border`, 12/600, pill radius;
  - a health badge: icon and text in the success, warning or danger token, so colour is never
    the only signal;
  - on the right, "Edit project" (secondary) and a More menu (Delete project, Copy link).
- A facts row at 12px: Owner as a 24px Persona with the name, then Due, Priority and Program,
  each with a muted label.
- Section tabs: Fluent `Pivot` (`headersOnly`, links format, overflow menu) on a full-width
  `--border` baseline.
  - Content goes in a `tabpanel` labelled by the tab.
  - URL state is kept, and switching tabs still adds no Back step.

**Overview (`OverviewTab`).** A summary grid, `minmax(0,2fr) minmax(280px,1fr)`, gap 16.

- Left column:
  - **About**: Objective and Description as prose.
  - **Details**: a view-mode `SpeelForm` without the fields the header already shows (Title,
    Status, Owner).
- Right column:
  - **Progress**: done/total tasks as a `ui.ProgressBar`, and counts per status that link to
    the board.
  - **Next milestones**: the next three, each with date and health.
  - **Team**: the owner and reviewers as Personas.
- Stage 3 adds Top risks and Last status as more right-column cards.

**Portfolio (`ProjectsScreen`).**

- One toolbar row:
  - New project;
  - the view picker, via the documented `toolbar={views.picker}` idiom;
  - grouping as a `ui.Menu` button reading "Group: …", replacing the labelled Dropdown;
  - filters and search;
  - the table icons.
- `width="100%"`.
- Columns: Title, Status (pill), Health (badge), Owner (Persona), Program, Due, Budget.
- No "View" row action: the title already opens the project.

**Tasks board (`TaskBoard`, `TasksTab`).**

- The toolbar holds New task, a filter box (title or assignee) and the Board/List toggles.
- Lanes stretch to full height (a minimum of 360px) and show a count badge. Only Blocked gets
  an accent: a 2px `--danger` top.
- Each card shows:
  - its title link;
  - a More (…) menu holding Move to ▸, Open and Delete, replacing the `MoveToFolder` glyph;
  - the assignee as a Persona coin;
  - a short due date ("Dec 29", with the year only when it isn't this year);
  - Late or Due soon as icon and text.
- A quiet "+ Add task" at the foot of To Do, with Status preset.
- The keyboard path stays: a move keeps focus on the card's menu button and is announced.

**Tasks list, Milestones, Files.**

- `width="100%"`; the main action in the toolbar slot.
- The assignee as a Persona.
- Milestones hides Health once Status is Complete.
- Files gets a file-type icon before the name and the folder as a muted path. Its empty state
  is one centred block ("No files yet", an Upload file button), with no search and no count.

**Task panel (`TaskDetailPanel`, `TaskComments`).**

- The panel header holds the title, the status pill and the Edit/More actions. The app
  controls view and edit mode.
- 16px below the title.
- Empty fields are hidden in view mode.
- The section titled "Details" is renamed "Notes".
- Comments show a 32px Persona, the name at 14/600, a muted 12px timestamp, and the body at
  72ch.

**Things that look broken.**

- Due dates show a time (Tasks list and task panel), but the field is date-only: fix the
  entity's format for Tasks and Milestone.
- In the New project modal, Reviewers renders as a disabled box and Owner as a plain textbox.
  Wire people search, or hide the field when search is unavailable. Also fold Team into
  Basics there.
- The disabled "Post comment" button is nearly invisible.

## Left to the builder

- Component boundaries: shared `StatusPill`, `HealthBadge`, `Card` and `PersonaName` in
  `src/app/shared/`.
- The ancestor hunt for the width bug.
- Persona sizes and initials colours.
- The empty-state wording.

## Verification

- The offline `app` suite, updated: header, tabs, Overview summary and toolbar rows. Plus a
  test that the app root fills its container, using the fixture host at several widths.
- `build:check`, `test:unit`, `test:app` and the root `verify` stay green.
- Screenshots of every screen in both skins at a 1040px column and at full bleed (1440).
- A live SharePoint check, with the owner's OK to start the serve.
