# Project tracker 3c-ii: monthly report print window — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** "Print" on the Reports screen opens a new browser window holding the whole pack,
all seven sections. The window is plain semantic HTML with one print stylesheet: A4 portrait,
page breaks, and table headers that repeat across pages. "Print / Save as PDF" then turns it
into the monthly PDF, with no SharePoint or Fluent chrome.

**Architecture:**

- A click opens an empty popup with `window.open`. The app writes a `<title>`, one `<style>`
  and a root `<div>` into the popup's document.
- A React 17 `createPortal` renders `ReportDocument` into that root, from the same
  `ReportSnapshot` the screen holds: the stored snapshot for a Finalised month, the live
  preview otherwise.
- The portal is owned by the Reports screen. When the popup closes, the portal unmounts. When
  the screen unmounts, it closes the popup.
- `ReportDocument` uses only plain elements and `rp-*` classes: no adapter, no Fluent, no
  icons.

**Tech Stack:** React 17 (`createPortal`), Playwright's offline `app` project (the `popup`
event), live `e2e` (`page.pdf()` on the popup).

**Spec:** `docs/superpowers/specs/2026-12-09-tracker-3c-reports-design.md` (Print, Verification)
and the parent `docs/superpowers/specs/2026-12-08-project-tracker-app-design.md` (cycle step 4,
"The print layout is deliberately skin-independent: black on white, print CSS").

## Depends on 3c-i

This plan builds on 3c-i (`2026-12-09-tracker-3c1-reports.md`), merged or on the same branch.
Reconcile each item before the task that uses it.

| 3c-i item                                                                                                                                           | Used by |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| `reportTypes.ts`: `ReportSnapshot` and the six `*Data` interfaces, `Trend`                                                                          | 2       |
| `reportMonths.ts`: `MonthReportState`, `showsSnapshot`                                                                                              | 1, 2    |
| `ReportsScreen` / `ReportHeader` (the actions slot, the current `view.snapshot`, state and report); the Finalise button as the primary when offered | 1       |
| The section names (Global Constraints of 3c-i); the fixture's Finalised M−3 ("Old intranet", R-09)                                                  | 2       |
| `tests/app/reports.spec.ts` helpers; `tests/reports.spec.ts` (live), `reports` in the e2e regex                                                     | 1–3     |
| 3b's `monthName`; the shared `shortDate`                                                                                                            | 2       |

## Global Constraints

- Public repo rules, the showcase boundary, and the registry integrity test, as in 3c-i. New
  mark: `report.print`.
- The print document contains **no** Fluent or shadcn components, no `useSpeelUI`, no Fluent
  icons, no `ms-*` classes, no `pt-*` classes and no stylesheet links. Its only styles are its
  own `<style>` element.
- A4 portrait: `@page { size: A4 portrait; margin: 16mm }`. Black on white.
- A page break comes before each of sections 2–7, and before each section-3 project page
  except the first. That first page follows the section-3 heading, so it never strands the
  heading alone.
- Table headers repeat (`thead { display: table-header-group }`), and rows don't split
  (`tr { break-inside: avoid }`).
- The toolbar is hidden when printing (`@media print`). It holds "Print / Save as PDF", the
  month name and the state.
- Only a Finalised month renders without the watermark. Every other month carries "Draft
  preview — not finalised".
- The window opens only from a user click (popup blockers).
- Gates and commits: as in 3c-i.

## Calls this plan makes beyond the design

- **The popup is opened with `window.open("", "_blank", "popup,width=900,height=1100")`**, without
  `noopener`, so the app can write into it.
  - If it returns null, toast error: "The browser blocked the print window. Allow pop-ups
    for this site, then try again."
  - Clicking Print while a window is open re-focuses it, and doesn't open a second one.
- **Lifecycle.**
  - The popup's `pagehide` unmounts the portal.
  - The screen's unmount closes the popup.
  - The portal re-renders when the screen's snapshot changes, so a preview reloaded after
    Finalise turns into the frozen pack without the watermark.
- **Button.** The "Print" button (secondary, icon `Print`) sits in the header actions. It's
  primary on a Finalised month, where Finalise isn't offered. It's disabled while the view
  loads.
- **Typography in print units:**
  - body 10.5pt/1.4, in system sans;
  - h1 20pt, h2 15pt, h3 12.5pt;
  - tables 9pt, with 0.5pt rules;
  - the watermark a fixed, rotated, light grey 48pt text, which Chromium repeats on every
    printed page.
- **The cover:**
  - h1 "Monthly report — <monthName>";
  - a line reading "Finalised <date> by <name>" for a Finalised month, or "Generated <date>"
    otherwise;
  - section 1 follows on the same page.
- **Section 3's project pages:**
  - h3 is the project title;
  - a facts line: "Owner · Status · % Complete";
  - then a `<dl>`: Objective, Progress This Month, Issues/Blockers, Next Steps;
  - an unsubmitted project reads "No status submitted" in each field.
- **Trend in print:** "↑ Up", "↓ Down", "→ Same", "New" or "—"; the word is always present.
- **The document title** is `"Report <YYYY-MM>"`, so Save as PDF suggests that file name.

## Review Focus

1. **Popup blocked** (`window.open` returns null). The toast says so, and nothing throws.
   Task 1 test.
2. **The user closes the print window, then clicks Print again.** A fresh window opens with
   the full pack. Task 1 test.
3. **Leaving Reports with the window open** closes it, and leaves no orphan portal. Task 1
   test.
4. **A long section 4** (many risks). The header row repeats, and rows don't split.
   Task 2 asserts the computed `display` and `break-inside`. The live PDF in Task 3 shows it.
5. **A Finalised month whose live data changed.** The print shows the frozen values, with no
   watermark. Task 2 test, against the seeded M−3.

---

### Task 1: The print window — open, toolbar, lifecycle

**Files:**

- Create:
  - `src/app/reports/print/printStyles.ts` (exports `PRINT_CSS: string`);
  - `src/app/reports/print/usePrintWindow.ts`;
  - `src/app/reports/print/PrintWindow.tsx`.
- Modify: `src/app/reports/ReportHeader.tsx` and `ReportsScreen.tsx` (the Print button; mount
  `PrintWindow`).
- Test: `tests/app/reportPrint.spec.ts` (new).

**Interfaces:**

- `usePrintWindow(title: string): { target: HTMLElement | null; open: () => boolean; close: () => void }`:
  - `open` returns false when blocked;
  - `target` is the popup's root `<div id="report-print">`;
  - it sets `document.title` and appends `<style>{PRINT_CSS}</style>` once per window.
- `PrintWindow: React.FC<{ target: HTMLElement; children: React.ReactNode }>` is
  `ReactDOM.createPortal(children, target)`.
- `PrintToolbar` (inside `PrintWindow.tsx`) is `<div className="rp-toolbar" role="toolbar" aria-label="Print">`
  holding:
  - `<button type="button">Print / Save as PDF</button>`, which calls the popup's `print()`;
  - `<span>` "<monthName> · <state>".
- The Print button is marked `data-feature="report.print"`. Until Task 2, the window body is
  `<h1>Monthly report — <monthName></h1>`.

- [ ] **Step 1: app tests** in `reportPrint.spec.ts`. Open the popup with
      `const [popup] = await Promise.all([page.waitForEvent("popup"), page.getByRole("button", { name: "Print" }).click()])`.
  - **On <M−3>:**
    - a popup opens;
    - its title is `Report <M−3 key>`;
    - its h1 reads "Monthly report — <M−3 name>";
    - the toolbar reads "<M−3 name> · Finalised".
  - **Print / Save as PDF.** First stub `popup.evaluate(() => { window.print = () => { (window as any).__printed = true } })`.
    Clicking calls it, and `__printed` is true.
  - **`popup.emulateMedia({ media: "print" })`:** the toolbar isn't visible.
  - **No chrome:**
    - `popup.locator('[class*="ms-"], [class*="pt-"], link[rel="stylesheet"], i[data-icon-name]')`
      has count 0;
    - `popup.locator("style")` has count 1.
  - **Blocked.** With `page.addInitScript(() => { window.open = () => null })` before
    `openApp`, clicking Print shows "The browser blocked the print window" and the page
    doesn't crash.
  - **Close and reopen.** Close the popup; clicking Print again opens a new one with the h1.
  - **Leaving Reports.** With the popup open, clicking Projects in the nav closes it
    (`popup.isClosed()` becomes true).

  Run `npm run test:app`. Expected: FAIL.

- [ ] **Step 2:** Implement. Run `npm run test:app && npm run build:check`. Expected: PASS.
- [ ] **Step 3:** Commit `feat(sample): report print window`.

### Task 2: The printed pack — seven sections, page breaks, watermark

**Files:**

- Create: `src/app/reports/print/ReportDocument.tsx` (and its section components in the same
  folder, as the builder sees fit).
- Modify: `src/app/reports/print/printStyles.ts`, `PrintWindow.tsx` (render `ReportDocument`).
- Test: `tests/app/reportPrint.spec.ts`.

**Interfaces:**

- `ReportDocument: React.FC<{ snapshot: ReportSnapshot; state: MonthReportState; finalisedBy: string | null; finalisedAt: Date | null; today: Date }>`:
  - `<article className="rp-report">`, then the cover (h1 and the line);
  - `<p className="rp-watermark" aria-hidden="true">Draft preview — not finalised</p>` unless
    `showsSnapshot(state)`;
  - seven `<section className="rp-section" data-section="1…7">`, each with its h2 named
    exactly as in 3c-i. Section 1 is a two-column `<table>` of the seven counts. Sections 2
    and 4–7 are `<table>`s with `<thead>` headers matching 3c-i's screen columns, with plain
    text cells.
  - Section 3 holds one `<article className="rp-project">` per entry, laid out as the calls
    above describe.
- `PRINT_CSS` holds:
  - `.rp-section + .rp-section { break-before: page }`;
  - `.rp-project + .rp-project { break-before: page }`;
  - `thead { display: table-header-group }`;
  - `tr { break-inside: avoid }`;
  - the `@page` rule, the `@media print` toolbar rule, and the watermark.

- [ ] **Step 1: app tests** in `reportPrint.spec.ts`:
  - **<M> (preview):**
    - `section[data-section]` count is 7, and their h2 texts are the seven names in order;
    - `article.rp-project` count is 2;
    - the watermark is present.
  - **Page breaks** (computed in the popup with `getComputedStyle`):
    - `breakBefore` is "page" for sections 2–7 and "auto" for section 1;
    - it's "auto" for the first project page and "page" for the second;
    - `thead` `display` is "table-header-group";
    - a `tr` has `break-inside` "avoid".
  - **Section 4** lists R-01 with "↑ Up". **Section 3**'s Vendor audit page reads "No status
    submitted".
  - **<M−3> (Finalised):**
    - no watermark;
    - the cover reads "Finalised" and "Avery Park";
    - section 2 lists "Old intranet", not "Intranet refresh";
    - section 4 lists "Old risk".
  - **Live update.** With the <M> popup open, finalise <M> from the screen (Report Managers
    fixture). The popup's watermark disappears and the cover reads "Finalised", without
    reopening the window.

  Run. Expected: FAIL.

- [ ] **Step 2:** Implement. Run `npm run test:app && npm run build:check`. Expected: PASS.
- [ ] **Step 3:** Commit `feat(sample): printed report pack with page breaks`.

### Task 3: Showcase, docs, live print check

**Files:**

- Modify: `src/showcase/registry.ts`. The entry is `report.print`:
  - capabilities: "plain print layout rendered from the frozen `ReportSnapshot` (Json
    shapes)" and "React portal into a print window" (an app technique: name `@speel/core`
    shapes as the capability);
  - docs: `speel-core/docs/shapes.md`.
- Modify: `tests/reports.spec.ts` (live), adding a print step.
- Modify: `samples/spfx-sample/README.md` ("Using it": Print, Save as PDF, pop-ups); the parent
  spec (Delivery 3c reads `— **done**`; drop the "3c-i" note).

- [ ] **Step 1:** Add the registry entry. Watch the integrity test FAIL without it, then PASS.
- [ ] **Step 2:** Live spec. After step 3 of 3c-i's live spec (<M−1> Finalised):
  - click Print and catch the popup;
  - check that its text contains every section name and no "SharePoint", suite-bar or
    left-nav text;
  - `await popup.pdf({ format: "A4" })`, saved to the scratchpad. Its page count (counted
    from `/Type /Page` entries) is at least 2 + the number of open projects;
  - close the popup before the cleanup.
- [ ] **Step 3:** Run `build:check`, `test:unit` and `test:app`, then the root `npm run verify`
      and `npm run format:check`. Commit `docs(sample): report print showcase entry and README`.
- [ ] **Step 4: live check:**
  - the full e2e suite;
  - print preview screenshots of the popup (screen and `emulateMedia("print")`) for a
    Finalised and a preview month, in both skins (the popup must look the same in both);
  - open the saved PDF's first pages and confirm pagination and that no SharePoint chrome
    shows.

  Fix live findings TDD and re-verify them live.
