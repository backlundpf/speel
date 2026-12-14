# `@speel/react` polish (2b) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Five baseline fixes in `@speel/react`, each standing on its own for any speel consumer: pressed-state ARIA, the section rule and display labels, the modal footer, empty-table chrome, and Fluent row alignment.

**Architecture:**

- Each fix lives where its problem is:
  - skin-agnostic code under `packages/speel-react/src/{form,surface,table}`;
  - the Fluent v8 skin in `packages/speel-react/src/fluent-v8/primitives.tsx`;
  - the shadcn skin authored in `registry/src/speel-shadcn/*`, then synced into `samples/spfx-sample`.
- No new required adapter members, and no new props on `FieldDisplay` or `SpeelTable`.

**Tech Stack:**

- React 17, Fluent UI v8, shadcn/Radix (registry), Tailwind v4.
- Vitest with Testing Library (package and registry).
- Playwright `layout` project (sample).

**Spec:** `docs/superpowers/specs/2026-12-14-react-polish-design.md`

## Global Constraints

- **Feature parity, not visual parity.** shadcn stays minimal and dense. A Fluent-only look problem stays in Fluent.
- `SpeelUIAdapter` gains no required member. Optional props on existing members need a doc comment.
- shadcn changes are authored in `registry/` first, then synced:
  - `npm run registry:build` (rebuilds `registry/public/r/speel-shadcn.json`, which is committed);
  - then `npm run sync:skin` in the sample;
  - `check:skin` must pass.
- One changeset, `.changeset/react-polish.md`, `"@speel/react": minor` (consumer-visible behaviour changes). Never `major`.
- Docs: topic pages keep their four H2s and stay at 100–250 lines (the table pages sit near 250; trim if needed).
- The public repo rule: no consumer names anywhere (CLAUDE.md).
- Gates:
  - root `npm run verify`;
  - `npm run format:check`;
  - in `samples/spfx-sample`, the `unit`, `layout` and `app` Playwright projects, plus `npm run build:check`.

## Review Focus

1. **The column chooser and header filter in both skins** expose `aria-expanded`, never `aria-pressed` (a disclosure isn't a toggle), and the active filter still _looks_ active.
2. **A search that matches nothing** keeps the search box, its text and its focus. Only a table with no items at all hides its search box and count.
3. **A Fluent row that wraps** still grows. Its single-line neighbour cells are centred, not top-aligned. A row with row actions is exactly as tall as a plain row.
4. **A Fluent modal whose body stops scrolling** after a resize or fullscreen loses its footer separator, and gains it back when the body overflows again.
5. **A view-mode form on a dark theme:** the section rule is visible, because it derives from `currentColor`, not a fixed black.

---

### Task 1: Pressed-state ARIA

**Files:**

- Modify: `packages/speel-react/src/adapter/SpeelUIAdapter.ts:231`, adding a doc comment on `toggled`: "a toggle: rendered pressed, with `aria-pressed`. Not for buttons that open a popover; those use `ariaExpanded`."
- Modify: `packages/speel-react/src/fluent-v8/primitives.tsx`:
  - `V8IconButton` (~461): pass `toggle` when `p.toggled !== undefined`, so Fluent emits `aria-pressed`;
  - fullscreen button (~721): `toggle` + `checked={fullscreen}`.
- Modify: `packages/speel-react/src/table/ColumnChooser.tsx:36-43`: stop passing `toggled`.
- Modify: `registry/src/speel-shadcn/table.tsx:196-201`: the header filter shows active without `aria-pressed` (an `bg-accent` class or `data-active`, not `toggled`).
- Modify: `registry/src/speel-shadcn/overlays.tsx:275-290`: fullscreen `aria-pressed={fullscreen}`.
- Test:
  - `packages/speel-react/test/fluentV8.primitives.test.tsx`;
  - `packages/speel-react/test/fluentV8.surfaceNames.test.tsx`;
  - `registry/tests/button.test.tsx`;
  - `registry/tests/overlays-names.test.tsx`;
  - `registry/tests/table.test.tsx`;
  - `packages/speel-react/test/SpeelTable.test.tsx`.

- [ ] **Step 1: Failing tests**
  - Fluent `ui.IconButton toggled={true}` has `aria-pressed="true"`; `toggled={false}` has `"false"`; with no `toggled`, no attribute at all.
  - Fluent and shadcn modal fullscreen buttons read `aria-pressed="false"`, then `"true"` after a click.
  - In both skins the column chooser button has `aria-expanded` and no `aria-pressed`. Assert this through a real-skin `SpeelTable` (`columnChooser`), not only the fake adapter.
  - The shadcn header filter button has no `aria-pressed`, and carries its active marker when a filter is set.
- [ ] **Step 2:** Run them. Expect FAIL:
  - `cd packages/speel-react && npx vitest run test/fluentV8.primitives.test.tsx test/fluentV8.surfaceNames.test.tsx`
  - `cd registry && npx vitest run tests/button.test.tsx tests/overlays-names.test.tsx tests/table.test.tsx`
- [ ] **Step 3:** Implement as listed under Files.
- [ ] **Step 4:** Re-run the commands. Expect PASS. Then run the full package and registry suites.
- [ ] **Step 5:** Commit: `fix(react): toggles say pressed; disclosures don't`

### Task 2: Section rule and display labels

**Files:**

- Modify: `packages/speel-react/src/form/EntityFormBody.tsx:45`: the rule becomes `borderBottom: "1px solid color-mix(in srgb, currentColor 15%, transparent)"`, inline style kept.
  - If jsdom can't parse `color-mix`, use an `opacity`-free equivalent, such as a pseudo-element-free `box-shadow: inset 0 -1px 0 currentColor` plus `opacity` on a wrapper only. Prefer `color-mix`. SharePoint's supported browsers all support it. Record a ruling either way.
- Modify: `packages/speel-react/src/fluent-v8/primitives.tsx` `V8FieldDisplay` (~1701): the label is 12px, regular weight, `theme.palette.neutralSecondary`.
  - Pass Fluent Label `styles`, or a display-only label, through `V8Field`. Don't change the input-field label path.
- Modify: `registry/src/speel-shadcn/fields.tsx` `ShadFieldDisplay` (~558): the label takes `text-muted-foreground`. Its size and weight are unchanged.
- Test:
  - `packages/speel-react/test/EntityFields.sections.test.tsx`;
  - `packages/speel-react/test/fluentV8.fieldDisplay.test.tsx`;
  - `registry/tests/field-description.test.tsx` (or a new `registry/tests/field-display.test.tsx`).

- [ ] **Step 1: Failing tests**
  - A section heading's computed `border-bottom-color` is not `rgba(0, 0, 0, 0.1)` and contains `currentcolor`/`color-mix`. Read the inline style string if jsdom normalises it away.
  - The Fluent display label's font size is `12px`, and its colour equals the theme's `neutralSecondary`. An input field's label in the same render is unchanged: 14px, semibold.
  - The shadcn display label has the `text-muted-foreground` class, and an input's label doesn't.
- [ ] **Step 2:** Run them. Expect FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run them. Expect PASS; the package and registry suites stay green.
- [ ] **Step 5:** Commit: `fix(react): the section rule follows the theme; display labels read as labels`

### Task 3: Modal footer

**Files:**

- Modify: `packages/speel-react/src/surface/SpeelModal.tsx:308-313`: pass `footer` only when the content-mode `actions` are defined. A form-mode footer is unchanged.
- Modify: `packages/speel-react/src/fluent-v8/primitives.tsx`:
  - modal (~698-770): the footer's top border shows only while the body overflows. Track `bodyRef`'s `scrollHeight > clientHeight` with a `ResizeObserver` on the body and its first child, re-checked on fullscreen and resize.
  - header and footer rule colour: `theme.semanticColors.bodyDivider` (or `neutralLighter`), not `rgba(0,0,0,0.1)`.
- Test:
  - `packages/speel-react/test/` (a SpeelModal test: no actions means no footer element, in the fake adapter and Fluent);
  - `registry/tests/overlays-sizing.test.tsx` (a shadcn modal with no actions has no footer);
  - `samples/spfx-sample/tests/layout/modalLayout.spec.ts` (Fluent: there is no separator while the body fits, and a separator once it overflows; the modal fixture already scrolls the body).

- [ ] **Step 1: Failing tests**
  - Content-mode `SpeelModal` without `actions`: no footer container, in both skins.
  - Layout: the short-body Fluent modal's footer has `border-top-width` 0 or a transparent colour. The tall-body one has a visible border whose colour isn't `rgba(0, 0, 0, 0.1)`.
- [ ] **Step 2:** Run them. Expect FAIL:
  - `cd samples/spfx-sample && npx playwright test --project=layout tests/layout/modalLayout.spec.ts`
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run them. Expect PASS, and the layout project stays green.
- [ ] **Step 5:** Commit: `fix(react): a modal footer only when it has actions; Fluent's rule only while the body scrolls`

### Task 4: Empty tables

**Files:**

- Modify: `packages/speel-react/src/table/SpeelTable.tsx`. Let `bare = items.length === 0 && !searchActive && !hasActiveFilters`.
  - When `bare`, don't pass `search` (~597).
  - When `bare`, don't render the item count. Either `TableFooter` gets `hideCount`, or the footer isn't rendered when there's also no paging. Choose the smaller change.
  - Other toolbar slots (consumer `toolbar`, new buttons, export, chooser) are unchanged.
- Modify: `packages/speel-react/src/table/TableFooter.tsx` only if needed.
- Test: `packages/speel-react/test/SpeelTable.test.tsx` and `test/search.test.tsx` (fake adapter); one Fluent smoke assertion in `test/fluentV8.smoke.test.tsx`.

- [ ] **Step 1: Failing tests**
  - `items=[]` with `search` set: there's no searchbox and no text matching `/\d+ items?/`, and the empty message shows.
  - 3 items, then search text matching none: the searchbox is still present with its value and keeps focus, and the footer reads "0 of 3 items".
  - Items going from 3 to 0 with no search text: the searchbox disappears.
  - With an active filter matching none: the chrome stays.
- [ ] **Step 2:** Run them. Expect FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run them. Expect PASS. Fix any existing test that asserted "0 items" on an empty table, updating it to the new rule, not deleting it.
- [ ] **Step 5:** Commit: `feat(react): an empty table shows its message, not a search box and "0 items"`

### Task 5: Fluent rows: centred, and action rows no taller

**Files:**

- Modify: `packages/speel-react/src/fluent-v8/primitives.tsx` `V8Table` (~1192-1523):
  - centre cell content vertically. Use DetailsRow `styles` through `onRenderRow`: the cell is centred within the row (flex `alignItems: center` on the cells container, or `alignSelf: center` plus padding on cells), with the 42px minimum kept;
  - shrink the row-action buttons so a row with actions is 42px, e.g. 24px buttons like the header filter (primitives.tsx ~869). The 32px slot width in `SpeelTable.tsx:453-490` may stay as the hit-target column width.
- Modify: `registry/src/speel-shadcn/*` only if the shadcn layout test (below) shows an action row taller than a plain row. In that case trim the action buttons to the line height.
- Test: `samples/spfx-sample/tests/layout/tableLayout.spec.ts` and `shadcnLayout.spec.ts`.

- [ ] **Step 1: Failing tests** (layout project)
  - Fluent: a plain row's height is 42 (±1), and a row with row actions has the same height (±1).
  - Fluent: a single-line cell's text box is vertically centred in its row (|top gap − bottom gap| ≤ 2) beside a wrapping cell in the same row.
  - Fluent: a wrap row is still taller than a plain row (the existing test stays).
  - shadcn: an action row's height equals a plain row's (±1). If this passes already, ledger "shadcn unchanged".
- [ ] **Step 2:** Run them. Expect the Fluent ones to FAIL: `cd samples/spfx-sample && npx playwright test --project=layout`
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run them. Expect PASS, and the whole layout project stays green, including the link-row tests.
- [ ] **Step 5:** Commit: `fix(react): Fluent rows centre their cells; row actions fit the row`

### Task 6: Sync, sample, changeset, docs, live check

**Files:**

- `registry/public/r/speel-shadcn.json` (`npm run registry:build`)
- `samples/spfx-sample/src/components/speel/*` (`npm run sync:skin`)
- Sample specs that assumed the old chrome:
  - grep `tests/app` for `"0 items"`, an `aria-pressed` on the column chooser, and an empty footer;
  - update them to the new rules.
- `.changeset/react-polish.md` (minor), one line per change.
- Docs, each in its Capabilities and/or Boundaries section, with no new pages:
  - `packages/speel-react/docs/tables.md` (empty table; `SpeelTable` has no loading state, so show your own while loading);
  - `table-filtering.md`: fix "the chip bar carries the count" (the footer does);
  - `table-columns.md` (Fluent centres cells);
  - `forms.md` (section rule follows the theme; display labels);
  - `surfaces.md` (footer only with actions; Fluent's separator while scrolling);
  - `skins.md` (`toggled` means `aria-pressed`, and disclosures use `ariaExpanded`).
- Parent spec `docs/superpowers/specs/2026-12-08-project-tracker-app-design.md`: mark 2b **done**.

- [ ] **Step 1:** Sync and run `check:skin`. Run the sample's `unit`, `layout` and `app` projects and fix the specs. Then `build:check`.
- [ ] **Step 2:** Write the changeset and the docs. Re-verify each touched page's canonical example against `packages/speel-react/src/index.ts`.
- [ ] **Step 3:** Run root `npm run verify` and `npm run format:check`. Expect green; the only allowed warning is `.auth/*.json`.
- [ ] **Step 4: Live check** (the controller starts the serve):
  - the tracker in both skins at 1280: a table with row actions (the Risks tab), a view-mode form (the risk panel), a modal with a short and a long body, and an empty table (a project's Risks tab after filtering to none, and a project with no risks);
  - screenshots;
  - the full live e2e suite.
- [ ] **Step 5:** Commit: `docs(react): polish delta; sample synced`
