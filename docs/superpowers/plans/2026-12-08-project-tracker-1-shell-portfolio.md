# Project tracker, branch 1: shell, showcase layer, Lab, portfolio — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the sample's stacked demo page with the tracker's app shell and its first
screen (the Projects portfolio), move the demo panels into a Lab web part, and add the hidden,
removable showcase layer.

**Architecture:** The tracker web part (same manifest id as today's Project Dashboard, so the
deployed page keeps working) renders `TrackerApp` from `src/app/`. `src/app/` never imports
from `src/showcase/`; the showcase wraps the app element from outside via `withShowcase()` and
feeds the skin in through the app's `AppHost` context. The Lab web part and the skin map live
under `src/showcase/`, so standalone removal is one folder plus two lines.

**Tech Stack:** SPFx 1.22 (heft), React 17, Fluent v8, `@speel/*` via file: links, Playwright
(offline `unit` and new `app` projects; live `e2e`), esbuild 0.21 for offline bundles.

**Spec:** `docs/superpowers/specs/2026-12-08-project-tracker-app-design.md` (this plan is
Delivery step 1).

## Global Constraints

- Public repo: no consumer names; fictional seed data only (`contoso`-style).
- `src/app/**` must not import from `src/showcase/**`. Only `src/webparts/projectDashboard/ProjectDashboardWebPart.ts` may import `src/showcase`.
- Every app control renders through `useSpeelUI()` / speel components, so the skin swap reaches it.
- Showcase off by default; when off, no badge, panel, skin picker or speel vocabulary is visible, and the skin is Fluent v8.
- Schema changes only via `npm run migrations:add` (sample dir); snapshot committed.
- Sample gate: `npm --prefix samples/spfx-sample run build:check` (heft build) must pass after every task.
- Never start the SPFx serve or Playwright e2e without asking the user first.
- Stage files by name (sandbox placeholders); never `git add -A`.

## Review Focus

1. **Deep link to a missing/invalid project** (`?project=999`, `?project=abc`): app opens Projects, drops the param, shows an error toast only for a failed load — never a blank screen. (Task 3 app test.)
2. **Unknown `?view=`** (stale or typo'd link): falls back to Projects, never renders nothing. (Task 2 unit test on `parseRoute`.)
3. **Showcase off leaves no trace**: no `[data-showcase]` element and no text "Skin" anywhere. (Task 4 app test.)
4. **Skin switch keeps the route**: switching to shadcn with `?view=projects&project=3` keeps both params and the open project re-opens. (Task 4 app test.)
5. **Project with no DueDate / Complete status**: health is "—" / "Done", never "Late". (Task 3 unit test.)

---

## File structure

```
samples/spfx-sample/
  src/app/                         the product (ships standalone)
    host.tsx                       AppHost context: { ui, className } — default fluentV8Adapter
    route.ts                       parseRoute / useAppRoute (view, project, tab)
    screens.tsx                    SCREENS: nav entries → screen components
    AppShell.tsx                   header + nav + current screen
    TrackerApp.tsx                 SpeelProvider (db, identity, ui, peopleSearch) + AppShell
    projects/health.ts             projectHealth()
    projects/projectForm.ts        PROJECT_SECTIONS (moved from ProjectsDashboard)
    projects/ProjectsScreen.tsx    portfolio table + create/edit/view/delete + deep link
  src/showcase/                    removable layer
    index.tsx                      withShowcase(element)
    skins.ts                       SKINS map (moved from ProjectsDashboard)
    registry.ts                    FEATURES: id → capabilities + docs
    ShowcaseHost.tsx               toggle, skin state, AppHost provider, overlay
    Overlay.tsx                    badges + side panel
    lab/LabWebPart.ts(+manifest)   Lab web part
    lab/LabPage.tsx                SpeelProvider + skin picker + demo panels
    lab/*.tsx                      moved demo panels
  src/webparts/projectDashboard/   tracker web part entry (manifest id unchanged)
  tests/app/                       offline app tests (new `app` Playwright project)
  tests/unit/                      pure-logic tests (joined to the `unit` project)
```

---

### Task 1: Lab web part takes the demo panels

**Files:**

- Create: `src/showcase/skins.ts`, `src/showcase/lab/LabWebPart.ts`, `src/showcase/lab/LabWebPart.manifest.json`, `src/showcase/lab/LabPage.tsx`, `src/showcase/lab/ProgramsSection.tsx`
- Move (git mv): `src/webparts/projectDashboard/components/{FixWaveDemo,ModalSizingDemo,GroupedProjectsPanel,ArtifactsPanel}.tsx` → `src/showcase/lab/`
- Modify: `config/config.json` (add `lab-web-part` bundle), `tests/helpers/env.ts` (`SitePage` gains `"lab"` → `"Lab.aspx"`), `tests/pages/projectDashboard.page.ts` (`open("lab")` waits for heading "Speel Lab"), `tests/fixWave.spec.ts`, `tests/modalSizing.spec.ts` (open `"lab"`), `tests/README.md`

**Interfaces:**

- Produces: `SKINS: Record<Skin, { label: string; adapter: SpeelUIAdapter; className?: string }>`, `type Skin = "fluent" | "shadcn"`, `isSkin(s: string | null): s is Skin` in `src/showcase/skins.ts` (shadcn entry has `className: "speel-shadcn"`; the module imports `../styles/speel-shadcn.css`).
- Produces: `LabPage: React.FC<{ ctx: ProjectDashboardContext; peopleSearch?: PeopleSearch }>`.

- [ ] **Step 1:** Move the four panels; extract `ProgramsSection` from `ProjectsDashboard.tsx` into `lab/ProgramsSection.tsx`; fix their imports.
- [ ] **Step 2:** `LabPage` renders `<h2>Speel Lab</h2>`, the `?skin=` picker (as today's `SkinPicker`, reading `SKINS`), then GroupedProjectsPanel, ProgramsSection, ArtifactsPanel, FixWaveDemo, ModalSizingDemo inside one `SpeelProvider` (keyed by skin, `.speel-shadcn` wrapper for shadcn).
- [ ] **Step 3:** `LabWebPart` mirrors today's `ProjectDashboardWebPart` init (SharePoint provider, IndexedDB cache with `dbName: "speel-lab"`, graph people search, `FluentWrapper`). New manifest GUID, title "Speel Lab", group "Advanced". Add the bundle to `config/config.json` with entrypoint `./lib/showcase/lab/LabWebPart.js`.
- [ ] **Step 4:** Leave `ProjectsDashboard.tsx` rendering only the projects table for now (panels removed) so the build stays green.
- [ ] **Step 5:** Point `fixWave.spec.ts` and `modalSizing.spec.ts` at `open("lab")`; add `lab` to `SitePage`; document in `tests/README.md` that the Lab page must exist at `SP_BASE_URL/SitePages/Lab.aspx` with the Lab web part on it.
- [ ] **Step 6:** Run `npm run build:check` in the sample. Expected: heft build succeeds, `lib/showcase/lab/LabWebPart.js` exists.
- [ ] **Step 7:** Commit `feat(sample): move demo panels into a Lab web part`.

---

### Task 2: App host, route and shell

**Files:**

- Create: `src/app/host.tsx`, `src/app/route.ts`, `src/app/screens.tsx`, `src/app/AppShell.tsx`, `src/app/TrackerApp.tsx`
- Create: `tests/unit/route.spec.ts`; `tests/app/harness.ts`, `tests/app/appFixture.tsx`, `tests/app/shell.spec.ts`
- Modify: `playwright.config.ts` (unit `testMatch: /(helpers|unit)\/.*\.spec\.ts$/`; new project `app`, `testMatch: /app\/.*\.spec\.ts$/`, Desktop Chrome, 30s), `package.json` (`test:unit` → `playwright test --project=unit`; add `test:app`: `npm run tailwind:build && playwright test --project=app`), root `package.json` `verify` (append `&& npm --prefix samples/spfx-sample run test:app`), `tests/layout/harness.ts` (`bundle` passes `target: "es2022"` so standard decorators are lowered)
- Modify: `src/webparts/projectDashboard/ProjectDashboardWebPart.ts` (also init identity: `initSpeelIdentity(ctx, b => b.useProvider(useSharePointIdentity(this.context)))`; render `TrackerApp`), its manifest title "Project Tracker"; delete `components/ProjectDashboard.tsx`'s `<h2>` wrapper (render `TrackerApp` inside `FluentWrapper`)

**Interfaces:**

- Produces: `type View = "projects"`; `interface AppRoute { view: View; project: number | undefined; tab: string | undefined }`; `parseRoute(raw: { view: string | null; project: number | null; tab: string | null }): AppRoute`; `useAppRoute(): [AppRoute, (next: Partial<AppRoute>) => void]` (url params `view`, `project`, `tab`; `view` equal to the default is written as absent).
- Produces: `interface AppHostValue { ui: SpeelUIAdapter; className?: string }`, `AppHost` (React context, default `{ ui: fluentV8Adapter }`), `useAppHost()`.
- Produces: `SCREENS: readonly { view: View; label: string; Component: React.FC }[]` — branch 1 has only `{ view: "projects", label: "Projects", Component: ProjectsScreen }` (Task 3 supplies it; until then a stub component).
- Produces: `TrackerApp: React.FC<{ ctx: ProjectDashboardContext; identity: SpeelIdentity; peopleSearch?: PeopleSearch }>` — `SpeelProvider` keyed by the host's adapter, wrapped in a `div` with the host `className` when set; renders `AppShell`.
- Produces (test): `openApp(page, search: string): Promise<void>` in `tests/app/harness.ts` — bundles `appFixture.tsx` (reusing `bundle` from `tests/layout/harness.ts`), serves it as `http://app.test/` + `search` via `page.route` (everything else aborted), waits for `body[data-ready="1"]`. `appFixture.tsx` builds the context with `FakeStorageProvider` (`@speel/core/testing`), identity with `FakeIdentityProvider` (`@speel/identity/testing`) + `createLocalUserSettingsStore()`, seeds three projects (Active due in 30 days, Active overdue, Complete), loads `lib/styles/speel-shadcn.css`, and renders `withShowcase(<TrackerApp/>)` (Task 4; until then plain `TrackerApp`).

- [ ] **Step 1: Failing unit test** `tests/unit/route.spec.ts`:
  - `parseRoute({ view: null, project: null, tab: null })` → `{ view: "projects", project: undefined, tab: undefined }`
  - `parseRoute({ view: "nonsense", project: 3, tab: "x" })` → `{ view: "projects", project: 3, tab: "x" }`
  - `parseRoute({ view: "projects", project: 0, tab: null }).project` → `undefined` (and `-2`, `1.5` likewise)
- [ ] **Step 2:** `npm run test:unit` — FAIL (module missing).
- [ ] **Step 3:** Implement `route.ts`, `host.tsx`, `screens.tsx` (stub Projects), `AppShell.tsx` (header with app name "Project Tracker", a `nav` with one link-button per screen marking the current one `aria-current="page"`, then the current screen), `TrackerApp.tsx`; rewire the web part.
- [ ] **Step 4:** `npm run test:unit` — PASS.
- [ ] **Step 5: App test** `tests/app/shell.spec.ts`: `openApp(page, "")` → `getByRole("navigation")` contains link/button "Projects" with `aria-current="page"`; `openApp(page, "?view=bogus")` → same.
- [ ] **Step 6:** `npm run test:app` — PASS. `npm run build:check` — PASS.
- [ ] **Step 7:** Commit `feat(sample): tracker app shell and routing`.

---

### Task 3: Projects portfolio

**Files:**

- Create: `src/app/projects/health.ts`, `src/app/projects/projectForm.ts`, `src/app/projects/ProjectsScreen.tsx`, `tests/unit/health.spec.ts`, `tests/app/projects.spec.ts`
- Modify: `src/app/screens.tsx` (real `ProjectsScreen`), `src/speel/ProjectDashboardContext.ts` (`public sharedViews = this.set(SharedTableView)`), migration via `npm run migrations:add -- AddSharedViews` (commit the generated migration + snapshot files), `tests/app/appFixture.tsx` seeds as above
- Delete: `src/webparts/projectDashboard/components/ProjectsDashboard.tsx` (its project create/edit/view/delete, upload-artifact row action, select column and `?project=` deep link move into `ProjectsScreen`; the select column is dropped — it demoed nothing a user acts on)

**Interfaces:**

- Produces: `type Health = "late" | "due-soon" | "on-track" | "done" | "none"`; `projectHealth(p: Pick<Project, "Status" | "DueDate">, today: Date): Health` — Complete → `done`; no DueDate → `none`; DueDate before today (date-only compare) → `late`; within 14 days → `due-soon`; else `on-track`. `HEALTH_LABEL: Record<Health, string>` = `{ late: "Late", "due-soon": "Due soon", "on-track": "On track", done: "Done", none: "—" }`.
- Produces: `PROJECT_SECTIONS: FormSection[]` (today's `SECTIONS`).
- Produces: `ProjectsScreen: React.FC` — reads the db via `useSpeelContext()`, identity via `useIdentity()` (both `@speel/react`), and the route via `useAppRoute()`.

- [ ] **Step 1: Failing unit test** `tests/unit/health.spec.ts` with `today = 2026-12-08`: Complete + overdue → `done`; Active, DueDate null → `none`; due 2026-12-07 → `late`; due 2026-12-08 → `due-soon`; due 2026-12-22 → `due-soon`; due 2026-12-23 → `on-track`.
- [ ] **Step 2:** `npm run test:unit` — FAIL. Implement `health.ts`. PASS.
- [ ] **Step 3:** Add `sharedViews` to the context; run `npm run migrations:add -- AddSharedViews` in the sample; confirm the generated migration creates list `Speel Shared Views` and nothing else.
- [ ] **Step 4:** Implement `ProjectsScreen`:
  - `useTableViews({ tableId: "pj", defaultViews, sharedViewStore: createEntitySharedViewStore(ctx, { canPublish: () => identity.authorization.hasPermission("addListItems", list(SHARED_VIEWS_LIST)) }) })`; render nothing while `views.loading`.
  - `defaultViews`: "Open projects" (Status filter select Planning/Active/On Hold), "All projects", "Completed" (Status Complete), "By owner" (grouped by Owner).
  - `SpeelEntityTable` of `Project` with `{...views.table}`, `toolbar={views.picker}`, `columnChooser`, search, `exportXlsx`, `exportCsv`, `print={{ title: "Projects" }}`; columns: Title (link → open, `projectHref`), Status, Priority, Owner, Program, DueDate, Budget (end-aligned), Health (`HEALTH_LABEL`, sortable by DueDate), Description (wrap, hidden by default in the views' column lists).
  - Toolbar button "New project" (primary) → create form (`PROJECT_SECTIONS`, modal). Row actions view/edit/delete + "Upload artifact" (document form, as today).
  - Opening a project sets `route.project`; closing clears it; mount with `route.project` loads via `findAsync` (Review Focus 1: invalid → drop param silently; load failure → toast "Could not open project" + drop).
  - Wrapper markup: `data-feature="portfolio.views"` on the toolbar area, `"portfolio.table"` on the table container, `"project.form"` on the New project button.
- [ ] **Step 5: App test** `tests/app/projects.spec.ts`:
  - default view shows the two Active titles and not the Complete one; switching the view picker to "All projects" shows all three.
  - the overdue project's Health cell reads "Late".
  - `openApp(page, "?project=999")` → table visible, URL has no `project` param, no dialog.
  - "New project" button visible.
- [ ] **Step 6:** `npm run test:app`, `npm run test:unit`, `npm run build:check` — PASS.
- [ ] **Step 7:** Commit `feat(sample): projects portfolio with views, export and health`.

---

### Task 4: Showcase layer

**Files:**

- Create: `src/showcase/index.tsx`, `src/showcase/registry.ts`, `src/showcase/ShowcaseHost.tsx`, `src/showcase/Overlay.tsx`, `tests/unit/showcase.spec.ts`, `tests/app/showcase.spec.ts`
- Modify: `src/webparts/projectDashboard/ProjectDashboardWebPart.ts` (one line: `withShowcase(...)` around the app element), `tests/app/appFixture.tsx` (render through `withShowcase`)

**Interfaces:**

- Consumes: `AppHost`, `AppHostValue` (Task 2); `SKINS`, `isSkin` (Task 1).
- Produces: `withShowcase(app: React.ReactElement): React.ReactElement`.
- Produces: `interface FeatureEntry { id: string; title: string; capabilities: readonly { pkg: "@speel/core" | "@speel/react" | "@speel/identity" | "@speel/pnpjs" | "@speel/migrations"; api: string }[]; docs: readonly string[] }` (docs = repo-relative paths such as `packages/speel-react/docs/table-views.md`); `FEATURES: readonly FeatureEntry[]`; `DOCS_BASE = "https://github.com/backlundpf/speel/blob/main/"`.
- Registry entries for branch 1: `portfolio.table` (SpeelEntityTable, columns, filtering/search, grouping, export, print), `portfolio.views` (useTableViews, createEntitySharedViewStore, SharedTableView, UserSetting, AuthorizationService), `project.form` (showForm/SpeelForm sections, hasValidation, conditional isRequired, hasCodec, hasOptionsQueryAsync, createsByForm, createsByDisplayField, showDocumentForm), `app.navigation` (useUrlState) — mark the nav with `data-feature="app.navigation"` in `AppShell`.

Behaviour:

- On when URL `showcase=1` (`useUrlState({ showcase: urlBoolean(), skin: urlString() })`); `Ctrl+Shift+F2` toggles it (writes/clears the param).
- Off: renders `app` unchanged, no wrapper element, no listeners beyond the shortcut.
- On: provides `AppHost` with `SKINS[skin]` (default fluent) and renders `Overlay`. The overlay scans `[data-feature]` inside the app root (MutationObserver + resize), places a small numbered badge (`data-showcase="badge"`, `aria-label="How this is built: <title>"`) at each element's top-right, and clicking one opens a fixed side panel (`data-showcase="panel"`, `role="complementary"`, `aria-label="Showcase"`) listing the entry's capabilities grouped by package and its docs as links (`DOCS_BASE + path`, new tab). The panel also holds the skin select (label "Skin") and a close button. Unknown ids get a badge titled with the raw id (never crash).

- [ ] **Step 1: Failing unit tests** `tests/unit/showcase.spec.ts`:
  - every `data-feature="…"` literal under `src/app/**/*.tsx` has a `FEATURES` entry (read files with `fs`, regex `data-feature="([^"]+)"`).
  - every `FEATURES[].docs` path exists on disk relative to the repo root.
  - `FEATURES` ids are unique.
  - no file under `src/` outside `src/showcase/` imports a path containing `showcase`, except `src/webparts/projectDashboard/ProjectDashboardWebPart.ts`.
- [ ] **Step 2:** `npm run test:unit` — FAIL. Implement `registry.ts`. PASS.
- [ ] **Step 3: Failing app test** `tests/app/showcase.spec.ts`:
  - `openApp(page, "")` → zero `[data-showcase]` elements; `getByText("Skin")` count 0.
  - `openApp(page, "?showcase=1")` → at least 3 `[data-showcase="badge"]`; clicking the `portfolio.views` badge opens the panel containing "useTableViews" and a link whose href ends `packages/speel-react/docs/table-views.md`.
  - in the panel choose Skin "shadcn/ui" → an element with class `speel-shadcn` contains the nav; URL keeps `showcase=1` and gains `skin=shadcn`.
  - `openApp(page, "?showcase=1&skin=shadcn&project=<seeded id>")` → project dialog open, rendered inside `.speel-shadcn` (Review Focus 4).
  - pressing `Control+Shift+F2` on a plain load shows badges; pressing again removes them.
- [ ] **Step 4:** Implement `ShowcaseHost`, `Overlay`, `index.tsx`; wire the web part line and fixture.
- [ ] **Step 5:** `npm run test:app`, `npm run test:unit`, `npm run build:check` — PASS.
- [ ] **Step 6:** Commit `feat(sample): removable showcase layer with feature map and skin toggle`.

---

### Task 5: Documentation, smoke update, live check

**Files:**

- Modify: `samples/spfx-sample/README.md` (replace the template boilerplate: what the app is, the three web parts and their pages, running it, the showcase layer and how to turn it on, **Removing the showcase** — delete `src/showcase/`, remove the `withShowcase` line in `ProjectDashboardWebPart.ts`, remove the `lab-web-part` bundle from `config/config.json`, delete `tests/app/showcase.spec.ts` and the two showcase unit checks, drop the Lab page), `tests/README.md` (app project), `tests/pages/projectDashboard.page.ts` and `tests/smoke.spec.ts` if they reference removed demo text
- Create: `.changeset/<name>.md` via `npx changeset --empty` only if the branch touched `packages/`

- [ ] **Step 1:** Update the docs above.
- [ ] **Step 2:** Root `npm run verify` and `npm run format:check` — PASS.
- [ ] **Step 3:** Ask the user before starting the serve; with approval, live-check on the test site: Projects screen loads real projects, save/publish a view, export, `?showcase=1` badges + skin switch, Lab page (after the user adds `Lab.aspx`) renders the panels; run `fixWave`, `modalSizing`, `fieldDemo`, `smoke` e2e specs.
- [ ] **Step 4:** Commit `docs(sample): tracker README and showcase removal guide`.
