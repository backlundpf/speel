# `@speel/react` polish (2b): design

Status: draft for owner approval (2026-12-14).

## Intent

The tracker's styling review (`2026-12-09-tracker-styling-design.md`, Approaches 1) found five rough edges in
`@speel/react`'s baseline: table rows, read-only field labels, the modal footer, empty-table chrome,
and pressed-state ARIA. The tracker found them, but speel is the product. Each fix here must stand on
its own for any `@speel/core` consumer, and nothing is added only to suit the tracker.

## Principles (owner, 2026-12-14)

- `@speel/react` is a reasonably configurable baseline for showing a speel model, plus a few common
  utilities. It is not an all-encompassing library, and it doesn't take on use-case-specific requests.
- **Feature parity, not visual parity.** Fluent is white-space heavy. The shadcn skin stays minimal
  and information-dense. A fix that is a Fluent look problem stays in Fluent.
- No new required adapter members: `SpeelUIAdapter` is a plain interface, and a custom skin must
  keep compiling.

## Approaches

1. **One polish branch, each fix judged on its own (chosen).** Five small changes, each with a test,
   each in whichever skin actually has the problem, and one changeset.
2. Make both skins look alike (42px rows, the same label style). Rejected: it trades shadcn's
   density for visual parity, which the owner ruled out.
3. Leave the library alone and patch the tracker's CSS. Rejected: the hard-coded colours and the
   missing ARIA are library bugs every consumer has.

## The changes

### 1. Table rows (Fluent only)

- **Fluent v8:** cell content is centred vertically, not top-aligned, and a row with row actions is
  no taller than a plain row (42px). The 32px action buttons shrink to fit the row, as the 24px
  header filter button already does.
- **shadcn:** no change. Its cells are already centred, and its height follows the density theme.
  It's checked against the same rule: an action row is no taller than a plain row. If it grows
  today, its action buttons are trimmed to the line height.
- Wrap rows still grow, and their single-line neighbours centre.

### 2. Read-only field labels, and the section rule

- **Section rule (both skins).** Its colour is hard-coded `rgba(0,0,0,0.1)` in skin-agnostic
  `EntityFormBody`. It takes a theme colour instead, using `currentColor` at low opacity so it
  follows any theme, dark included. No adapter change.
- **Display label (both skins).** A `FieldDisplay` label reads as a label, not an input caption:
  - Fluent: a muted 12px label (the theme's secondary text);
  - shadcn: its existing size, in `muted-foreground`.

  This applies wherever `FieldDisplay` renders: view-mode forms, and read-only fields inside edit
  forms. A read-only field looking different from its editable neighbours is honest: it isn't
  editable. No `mode` prop is added.

### 3. Modal footer

- **Fluent v8:** the footer's separator shows only while the body scrolls, as Fluent's own Panel
  does, and its colour comes from the theme, not `rgba(0,0,0,0.1)`. The header rule gets the same
  colour fix.
- **shadcn:** keeps its always-on token border. It is already themed and minimal.
- **Both skins (bug):** a content-mode `SpeelModal` with no actions renders no footer bar at all.
  Today the skins draw an empty, padded footer, because `ContentFooter` returns `null` inside an
  element that is always truthy.

### 4. Empty tables (both skins)

When a `SpeelTable` has **no items at all** (`items` is empty, with no search text), the toolbar hides the search box and the footer hides its "0 items" count. The empty
message shows alone.

- An active filter over no items keeps only its chip, so the view's filter stays visible and
  clearable (owner, 2026-12-14). Clearing it can reveal nothing, so the box and "0 of 0" go.
- Search text keeps the box, its text and focus, and the count.
- With items present but a search or filter matching none, everything stays, and the footer says
  "0 of N items".
- Other toolbar content stays: a consumer's own toolbar, and New buttons.
- `SpeelTable` has no loading state. A consumer that loads its own items shows its own loading UI
  first, as `SpeelEntityTable` does. That's documented.

### 5. Pressed-state ARIA (both skins)

- `IconButtonProps.toggled` means a toggle. Both skins render `aria-pressed`, and the prop gets a doc
  comment.
- **Fluent:** today it looks pressed but says nothing.
- **Disclosure buttons** (the column chooser, header filters: anything that opens a popover) do not
  pass `toggled`. They keep `aria-expanded`, and show "active" without claiming a pressed state.
  This corrects shadcn, which marks the column chooser `aria-pressed="false"`.
- **Fullscreen toggle (both skins):** `aria-pressed` reflects fullscreen.

## Out of scope

- No `mode` on `FieldDisplay` and no new adapter members.
- No loading prop on `SpeelTable`.
- No row-height option.
- The tracker's own views keep `ariaCurrent` (a "current choice" in a set, not a toggle).

## Delivery

- One branch, `feat/react-polish`, with one changeset.
- The Fluent v8 changes ship in the package.
- The shadcn changes are authored in `registry/` and synced into the sample (`registry:build`, then
  `npm run sync:skin`, then `check:skin`).
- Tests:
  - Fluent and registry unit tests for each change;
  - layout specs pin row height and centring (`tests/layout`);
  - the tracker sample's specs are updated where it relied on the old chrome.
- The docs delta updates `tables.md`, `table-columns.md`, `forms.md`, `surfaces.md` and `skins.md`
  (Capabilities and Boundaries).
- A live check of the tracker in both skins.
