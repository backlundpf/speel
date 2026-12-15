# Project Tracker (speel sample)

A SharePoint Framework app for tracking projects, built on speel. It is meant to be used day
to day — a portfolio of projects with saved views, grouping, export and print, and a workspace
per project for its tasks, milestones and files — and, underneath, to exercise every speel
capability through a real feature. A hidden **showcase layer** maps each feature back to the speel APIs it is built on.

The app is growing in stages (design:
[`docs/superpowers/specs/2026-12-08-project-tracker-app-design.md`](../../docs/superpowers/specs/2026-12-08-project-tracker-app-design.md)).
Today it has the app shell, the **Projects** portfolio, the project workspace, risks, monthly
status and reporting, customer access and a read-only **Customer Portal**; what comes next is
in [`docs/superpowers/specs/2026-12-15-tracker-followups.md`](../../docs/superpowers/specs/2026-12-15-tracker-followups.md).
To put it on a new site, follow [`DEPLOY.md`](DEPLOY.md).

## Web parts

One SPFx solution, four web parts, each on its own site page under `SitePages/`:

| Web part        | Page                    | What it is                                                                                        |
| --------------- | ----------------------- | ------------------------------------------------------------------------------------------------- |
| Project Tracker | `ProjectDashboard.aspx` | the app                                                                                           |
| Customer Portal | `CustomerPortal.aspx`   | what a customer sees: their projects, read-only (see [Customer access](#customer-access))         |
| Speel Admin     | `AdminDashboard.aspx`   | migrations manager, seed data, the `window.pd` console helpers                                    |
| Speel Lab       | `Lab.aspx`              | speel's edge-case and regression demos that are not tracker features (part of the showcase layer) |

SharePoint Framework 1.22, React 17, Fluent UI v8.

## Using it

- The top navigation has three screens, **Projects**, **Risks** and **Reports**; the current
  one is underlined.
- **Projects** lists the portfolio: a toolbar (New project, saved views, Group), then one row
  per project with its status, health, this month's status (None, Draft, Submitted or Locked —
  who still owes one; "—" for a project that isn't open), owner and due date. A project's
  title opens its workspace; Back, or the **Projects** breadcrumb, returns to the list.
- **Health** is the latest submitted monthly status's RAG with its month ("Yellow · Nov");
  with none submitted, the schedule's health (late, due soon, on track), labelled "· schedule".
  A draft never changes it.
- A **project workspace** opens on a header: the title with its status and health, the owner,
  due date, priority and program, **Edit project** (a panel), and a More menu (Copy link,
  Delete project). Below it are six section tabs, each its own link (arrow keys move between
  them; switching adds no Back step):
  - **Overview**: a summary, not a form — the objective, the details that hold something,
    the latest submitted status (RAG, month, key update), task progress by status, the next
    milestones, the top three open risks, and the team.
  - **Tasks**: a board by status, or the same tasks as a list. On the board, a filter box
    narrows the cards by title or assignee; each card's More menu moves it (Move to), opens
    it or deletes it, and a card also moves by drag and drop. Opening a task shows a panel:
    its status, Edit and More, the fields that hold something, and its comments.
  - **Milestones**: planned, forecast and actual dates. A Complete milestone needs its actual
    date, and the significant ones feed the monthly report.
  - **Risks**: the project's risks, open ones by default (Show: Open / All), highest rated
    first. A risk's rating is Likelihood × Impact (High, Medium or Low), and its ID (`R-07`)
    comes from the item id — both computed, never stored. Opening a risk shows a panel: its
    rating and status, Edit, **Close risk** (asks for the closed date) or **Reopen**, and its
    mitigations — strategy (one of four, or written in), action plan, owner, due date and
    status, with overdue ones flagged. A mitigation is added or edited in a form over the
    panel.
  - **Files**: the project's documents, uploaded into folders.
  - **Status**: one card per open month (this month, and last month until its report is
    final), newest first. With no status, **Start** creates a draft: % complete suggested from
    the tasks, last month's issues and next steps carried over, the rest blank. Opening the
    tab never creates one. A status is edited in place beside what the tracker knows (tasks
    done, milestones hit, the suggested %): **Submit** asks for a RAG and a key update, **Save
    draft** saves without; a submitted one can be saved again or put **Back to draft**. A
    locked month (final) is read-only. Past months are listed below and open read-only in a
    panel.
- **Risks** is the portfolio risk register: the open risks on open projects (Planning, Active
  or On Hold), highest rated first, with each risk's project, rating, owner, mitigations and
  next mitigation due. It has saved views, groups by project or owner, exports to Excel and
  prints. A risk opens the same panel; its project link opens that project's Risks tab.
- **Reports** is the monthly report. Pick a month (this month, the last six, and any month
  with a report); its state says Open, Finalising, Finalised, Reopened or Not finalised.
  **Submissions** shows each open project's status for the month, with a link to its Status
  tab. Below come the pack's seven sections — the executive summary as tiles, then project
  summaries, project detail (in the print layout), the risk register with each risk's trend
  against the last finalised month, mitigations, significant milestones and next month's
  tasks; each table exports to Excel from the button beside its heading. A month not yet
  final is a live preview; a finalised month shows only what was frozen, whatever has changed
  since.
  - **Print** opens the whole pack in a window of its own — plain black on white, no
    SharePoint or skin, a page per section and per project — with **Print / Save as PDF**.
    Any month but a finalised one prints with a "Draft preview — not finalised" watermark.
    The browser must allow pop-ups for the site; leaving Reports, or choosing another month,
    closes the window.
  - **Finalise** (Report Managers only) asks first — naming the open projects with no
    submitted status, which read "No status submitted" — then freezes the pack and locks the
    month's submitted statuses (drafts are left alone). A finalise that fails part-way shows
    "Finalise did not complete" with **Finalise again**.
  - **Reopen** unlocks the month's statuses; the month shows live until it is finalised again,
    which replaces the frozen pack.
- Deleting a project also deletes its tasks, comments, milestones, risks, mitigations, statuses
  and files
  into the site recycle bin. The project goes last: if one of them cannot be deleted (a locked file, say),
  the project stays, and deleting it again finishes the job. A finalised report keeps the
  project as it was.

The URL carries the place, so any of it can be linked:

| Parameter  | Meaning                                                                                      |
| ---------- | -------------------------------------------------------------------------------------------- |
| `project`  | the open project's id; absent = the portfolio                                                |
| `view`     | the screen: `risks` opens the register, `reports` the monthly report (absent = Projects)     |
| `tab`      | the workspace section: `tasks`, `milestones`, `risks`, `files`, `status` (absent = Overview) |
| `tasks`    | `list` shows the tasks as a table (absent = board)                                           |
| `risks`    | `all` shows a project's closed risks too (absent = open only)                                |
| `g`        | the portfolio's grouping: `status`, `owner`, `program`                                       |
| `rg`       | the register's grouping: `project`, `owner`                                                  |
| `month`    | the report's month, `YYYY-MM` (absent = the newest open month)                               |
| `showcase` | `1` turns the showcase layer on (see below)                                                  |

## Customer access

A customer's people read their own projects in the **Customer Portal**, a separate web part on
its own page; they never open the team's app. SharePoint's permissions do the keeping-apart,
the portal only shows what is there:

- Each customer (the Customers list) gets a SharePoint group, `<Customer> (customer)`, owned by
  the site's Owners group. Its people are managed in the site's group settings for now.
- **Customer access** on the Admin page sets each customer up (**Set up access**, or **Set up
  all**) and says when something has drifted; running it again repairs it. Setting up creates
  the group, a `customer-<id>` folder in each list a customer reads (projects, programs, tasks,
  milestones, statuses, files) that only the team, the owners and that customer's group can
  read, Read on the Customer Portal page and the lists every page needs (tags, shared views),
  and Contribute on the user settings list (their own table views). The team's page inherits the
  site's permissions, which customers do not have.
- A project with a customer lives in that customer's folders, and so does everything created
  under it. A status stays team-only while it is a draft and becomes readable by the customer
  when submitted.
- The team (the site's Members group) has Full Control on the site, so it can see and change
  everything, customer folders included.

The **Customer Portal** lists the customer's projects (a team member opening it sees every
customer's). A project opens on Overview, Milestones, Tasks (board or list, no comments), Files
and Status (submitted and locked months only). Nothing in it can be edited, and the team's own
figures (budget, repository, estimates, cost, billing) are left out.

## Running it

```bash
npm install
npm run dev          # Tailwind + heft serve; open a page with ?debugManifestsFile=…
```

Schema changes go through migrations: change the model in
`src/speel/ProjectDashboardContext.ts` or `src/entities/`, run `npm run migrations:add -- <Name>`,
commit the generated files, and apply from the Admin page. On the Admin page,
`window.pd.seed()` creates demo programs, customers and projects (a customer's own project
only once its access is set up — run the seed again after **Set up all**), each with tasks,
milestones, three risks with their mitigations, and its last two months' statuses (plus this
month's draft on the first project), and finalises the month before last through the real
finalise; it is safe to re-run. Risks and mitigations need the `AddRisks` migration, statuses
`AddStatuses`, reports `AddReports`. Finalise and Reopen need the **Report Managers**
SharePoint group: **Ensure Report Managers group** on the Admin page (or
`window.pd.reportManagers()`) creates it if missing and adds you; add other people in the
site's group settings.

## Layout

```
src/app/          the tracker (ships standalone); shared/ holds what the portal shares with it,
                  shared/styles.ts its CSS, shared/tokens.ts bridges the SharePoint theme into it
src/portal/       the Customer Portal's screens
src/showcase/     the showcase layer and the Lab web part (removable)
src/entities/     the model's entity classes
src/speel/        the DbContext and people search
src/migrations/   generated migrations + model snapshot
src/webparts/     web part entry points (tracker, portal, admin)
```

## The showcase layer

Add `?showcase=1` to the tracker's URL, or press **Ctrl+Shift+F2**. A numbered badge appears on
each feature; clicking one opens a panel naming the speel capabilities behind it, with links to
their docs. The panel also holds the **skin** picker (Fluent UI v8 or shadcn/ui), written to the
URL as `?skin=`. Off, nothing of it shows and the app renders in Fluent. Changing the skin, or
turning the showcase off while in shadcn, re-mounts the app: an open form closes without
saving (an open project re-opens from its link).

How it stays removable: `src/app/` never imports from `src/showcase/` (a unit test enforces
it). The app exposes one extension point, `AppHost` (`src/app/host.tsx`), through which a host
can supply the UI adapter; the showcase wraps the app element from outside with
`withShowcase()`, and app areas carry plain `data-feature="…"` attributes that the showcase's
registry (`src/showcase/registry.ts`) keys on.

### Removing the showcase

To publish the tracker on its own:

1. Delete `src/showcase/`.
2. In `src/webparts/projectDashboard/ProjectDashboardWebPart.ts`, remove the `withShowcase`
   import and render `element` directly.
3. Remove the `lab-web-part` bundle from `config/config.json`.
4. In the tests: delete `tests/app/showcase.spec.ts`, `tests/unit/showcase.spec.ts` and the Lab
   specs (`tests/fixWave.spec.ts`, `tests/modalSizing.spec.ts`); in `tests/app/appFixture.tsx`
   drop the `withShowcase` import and render `TrackerApp` directly; remove `lab` from
   `tests/helpers/env.ts`, its expectation from `tests/helpers/env.spec.ts`, and its branch in
   `tests/pages/projectDashboard.page.ts`'s `open()`.
5. Drop the `Lab.aspx` page from the site.

The `data-feature` attributes can stay; they are inert without the showcase.

## Tests

See [`tests/README.md`](tests/README.md): offline `unit`, `layout` and `app` suites (`npm run
test:unit`, `test:layout`, `test:app` — the last renders the real app over in-memory providers),
and the live `e2e` suite against a SharePoint test site.

## Package documentation

Full documentation for each `@speel/*` package is available in the package READMEs:

- [`@speel/core`](../../packages/speel-core/README.md) — data layer, modeling, querying, saving, relationships
- [`@speel/pnpjs`](../../packages/speel-pnpjs/README.md) — SharePoint provider and schema provider backed by PnPjs
- [`@speel/migrations`](../../packages/speel-migrations/README.md) — EF-Core-style schema migrations for SharePoint
- [`@speel/migrations-cli`](../../packages/speel-migrations-cli/README.md) — design-time CLI for generating migrations
- [`@speel/react`](../../packages/speel-react/README.md) — Fluent v8 components: forms, tables, surfaces, feedback

## References

- [Getting started with SharePoint Framework](https://docs.microsoft.com/sharepoint/dev/spfx/set-up-your-developer-tenant)
- [Building for Microsoft teams](https://docs.microsoft.com/sharepoint/dev/spfx/build-for-teams-overview)
- [Use Microsoft Graph in your solution](https://docs.microsoft.com/sharepoint/dev/spfx/web-parts/get-started/using-microsoft-graph-apis)
- [Publish SharePoint Framework applications to the Marketplace](https://docs.microsoft.com/sharepoint/dev/spfx/publish-to-marketplace-overview)
- [Microsoft 365 Patterns and Practices](https://aka.ms/m365pnp) - Guidance, tooling, samples and open-source controls for your Microsoft 365 development
- [Heft Documentation](https://heft.rushstack.io/)

## speel-shadcn skin in SPFx

The tracker (through the showcase's skin picker, `?showcase=1&skin=shadcn`) and the Lab page
(`?skin=shadcn`) prove the speel-shadcn skin running inside SPFx 1.22.2 (React 17.0.1). The following recipe reproduces the setup
in any SPFx project.

### 1. Install runtime deps

```bash
npm install radix-ui react-day-picker lucide-react clsx tailwind-merge class-variance-authority tw-animate-css
npm install -D tailwindcss @tailwindcss/cli
```

No Fluent packages are required — the shadcn skin does not use Fluent primitives.

### 2. Install the skin via `shadcn add`

This sample consumes the skin the way any shadcn project does — `shadcn add` from the
speel-shadcn registry, no hand-copying. Add a `components.json` (standard layout: skin
and stock ui land under `src/components/`, `cn` under `src/lib/`):

```json
{
  "$schema": "https://ui.shadcn.com/schema.json",
  "style": "new-york",
  "rsc": false,
  "tsx": true,
  "tailwind": {
    "config": "",
    "css": "src/styles/speel-shadcn.css",
    "baseColor": "neutral",
    "cssVariables": true,
    "prefix": ""
  },
  "aliases": {
    "components": "@/components",
    "utils": "@/lib/utils",
    "ui": "@/components/ui",
    "lib": "@/lib",
    "hooks": "@/hooks"
  },
  "iconLibrary": "lucide"
}
```

Then install (public URL, or the local artifact if you have this monorepo checked out —
the local path avoids needing your registry change pushed first):

```bash
npx shadcn@latest add https://raw.githubusercontent.com/backlundpf/speel/main/registry/public/r/speel-shadcn.json --overwrite
# local: npx shadcn@latest add ../../registry/public/r/speel-shadcn.json --overwrite
```

This writes the 9 adapter files to `src/components/speel/` (incl. `compat.ts`), 16 stock
shadcn components to `src/components/ui/`, `cn` to `src/lib/utils.ts`, and injects the
speel theme tokens into `src/styles/speel-shadcn.css`. (`command` is excluded — cmdk needs
React 18; the multiselect uses a radix Popover + listbox instead.)

**React 17 patch-after-add.** Upstream shadcn ships React 19 components; three need the
React-17 adaptations kept in `registry/src/components/ui/`. Re-copy them after each `add`:

```bash
for f in badge button calendar; do cp ../../registry/src/components/ui/$f.tsx src/components/ui/$f.tsx; done
```

`button`/`badge`: shadcn v4's plain-function `Button` can't receive a `ref` from radix
`asChild` triggers on React 17, so popovers/tooltips render unanchored and invisible —
they're wrapped in `forwardRef`. `calendar`: pinned to this react-day-picker's `classNames` API.

**In this monorepo, the registry is the only place the skin is authored.** Never edit
`src/components/speel/` here: change `registry/src/speel-shadcn/`, then run
`npm run sync:skin` from the repo root to copy the registry's files over this sample's.
`verify` runs `npm run check:skin`, which fails when the two differ.

### 3. Wire up TypeScript + webpack

```jsonc
// tsconfig.json — react-jsx matches the skin's automatic-runtime source (so shadcn add
// output needs no React-import patch); the react paths pins unify @types/react across the
// @speel/react file: symlink (else cross-package ReactElement types clash on React 17).
"compilerOptions": {
  "jsx": "react-jsx",
  "baseUrl": ".",
  "paths": {
    "@/*": ["src/*"],
    "react": ["node_modules/@types/react/index.d.ts"],
    "react/jsx-runtime": ["node_modules/@types/react/jsx-runtime.d.ts"],
    "react/jsx-dev-runtime": ["node_modules/@types/react/jsx-dev-runtime.d.ts"]
  }
}
```

tsconfig `paths` don't carry through heft's webpack stage, so alias `@` to the compiled
output in `config/spfx-customize-webpack.js`:

```js
config.resolve.alias["@"] = path.resolve(__dirname, "..", "lib");
config.module.rules.push({
  test: /\.mjs$/,
  resolve: { fullySpecified: false },
});
```

(The `.mjs` rule lets radix-ui's ESM import `react/jsx-runtime` without an extension.) If an
unanchored `lib`/`dist` `.gitignore` rule swallows `src/lib`/`src/components`, anchor those
ignores to the project root (`/lib`, `/dist`).

### 4. Tailwind sidecar CSS

The skin requires Tailwind-compiled CSS. SPFx shares a page with SharePoint, so the
sidecar's preflight is isolated behind cascade layers rather than shipped at full strength:

- Source entry: `src/styles/speel-shadcn.css` — declares the layer order
  `@layer preflight, theme, base, components, utilities` and imports
  `tailwindcss/preflight.css` into the lowest `preflight` layer, plus `theme.css`,
  `utilities.css`, and `tw-animate-css`. Because cascade layers always lose to unlayered
  rules and SharePoint's own CSS is unlayered, the global preflight is overridden across
  the SharePoint page — in practice it only takes effect on the skin's own elements. This
  sample scopes the tokens to `.speel-shadcn` rather than `:root`, so they never reach the
  page or a Fluent-skinned web part beside it; the skin's base styling plus component-scoped
  resets live under `.speel-shadcn` in `@layer base` too. Without the resets shadcn borders disappear and the box
  model inflates.
- Compile to `lib/styles/speel-shadcn.css` — a **build artifact** under the gitignored
  `lib/`, not a committed source file:

```bash
npm run tailwind:build   # calls: tailwindcss -i src/styles/speel-shadcn.css -o lib/styles/speel-shadcn.css --minify
```

The skin map (`src/showcase/skins.ts`) imports the **source** path `../styles/speel-shadcn.css`;
since webpack bundles from `lib/`, that resolves to the compiled `lib/styles/speel-shadcn.css`:

```tsx
import "../styles/speel-shadcn.css";
```

`npm run build` runs `tailwind:build` before `heft test` (and `heft test` drops `--clean`)
so the compiled artifact is present at bundle time. For **development**, run
`npm run tailwind:watch` in a **separate terminal** alongside `npm run start` — it keeps
`lib/styles/speel-shadcn.css` fresh as you edit. (Running both in one `concurrently` process
is unreliable: the watcher's automatic content detection trips over heft's `lib/` churn and
crashes with `inotify_add_watch … ENOENT`.)

### 5. Wrap the root element

The skin's CSS is scoped to `.speel-shadcn`. Every web part component root must carry
that class so the skin's base-layer rules (fonts, border colours, background) apply, and
so portaled surfaces (dialogs, popovers, sheets) self-tag correctly:

```tsx
<div className="speel-shadcn p-4">
  <SpeelProvider db={ctx} ui={shadcnAdapter}>
    {/* your content */}
  </SpeelProvider>
</div>
```

### 6. React 17 notes

Two changes distinguish the SPFx-safe skin from a plain shadcn setup:

- **`useStableId` shim** — `React.useId` is React 18+. The skin uses a
  `useStableId()` helper (`src/components/speel/compat.ts`) that falls back to a
  per-mount counter id on React 17.
- **No cmdk** — the Command palette component requires React 18 hooks. The multiselect
  Dropdown uses a radix `Popover` + native `listbox`/`option` roles instead. Arrow-key
  roving focus and toggle-by-click are implemented without cmdk.
- **`satisfies`-checked adapter cast** — the adapter object uses a compile-time
  `satisfies SpeelUIAdapter` check rather than an explicit type assertion; drop it if
  targeting strict React 17 typings that reject `satisfies`.
- **`forwardRef` on the stock ui `Button`** — shadcn's v4 `Button` is a plain function
  component (React 19 passes `ref` as a normal prop). On React 17, radix `asChild`
  triggers (`PopoverTrigger`, `TooltipTrigger`) can't pass their anchor ref to it, so
  the multiselect Dropdown, date picker, and tooltips render unanchored and zero-width —
  i.e. invisible. Wrap the vendored `Button` in `React.forwardRef`. Any other stock ui
  component you use as an `asChild` target needs the same.

### 7. Table scrolling in the SharePoint canvas

No action needed — handled in the skin, noted because the cause is non-obvious.
`ShadTable` wraps its table in `grid grid-cols-1` (= `minmax(0, 1fr)`). SharePoint
renders web parts inside a flex/grid section whose default `min-width: auto` would
otherwise let a wide table inflate its own container and defeat the table's
`overflow-x-auto`. The grid boundary caps the width so horizontal scrolling works.

## Project form (manual verification)

The project form's field behaviour is covered by the package unit tests; the following can only
be verified on a **real SharePoint page** (the local workbench does not inject theme tokens):

1. Open the tracker's page with the debug manifests and choose **New project**.
2. The form renders the `Project` fields in four sections with Fluent styling; a project's title
   opens the same form read-only, and the row's Edit action opens it in a panel.
3. **Validation:** clear `Title` and blur → "required"; a `Title` with punctuation → the
   letters-numbers-spaces-hyphens message; a negative `Budget` → "cannot be negative"; Priority
   High or Critical makes Budget required.
4. **Lookup (`Program`):** typing searches the Programs list; a name with no match opens a
   create form for the new program.
5. **People picker (`Owner`):** typing searches the directory via MS Graph — requires the
   `User.ReadBasic.All` permission in `config/package-solution.json`
   (`webApiPermissionRequests`) approved by a tenant admin. A picked user is ensured into the
   site.
