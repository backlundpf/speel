# SPFx sample — Playwright tests

Four layers:

- **Unit** (`tests/helpers/*.spec.ts`, `tests/unit/*.spec.ts`) — pure logic (`env`, `totp`, the
  app's route, health, board, folder, rating and open-project rules, the showcase registry and its import boundary). No browser, no
  tenant.
  Run: `npm run test:unit`
- **Layout** (`tests/layout/*.spec.ts`) — both table skins' real layout and line boxes in
  Chromium, offline. No tenant, no serve. Run: `npm run test:layout` — see
  [Layout tests](#layout-tests).
- **App** (`tests/app/*.spec.ts`) — the tracker itself, offline: `app/appFixture.tsx` renders
  the real app (with the showcase layer) over in-memory providers — core's
  `FakeStorageProvider`, identity's `FakeIdentityProvider`, settings in localStorage — served at
  `http://app.test/` so URL state behaves as on SharePoint. The fixture seeds a portfolio and
  one full workspace (Intranet refresh: tasks in every board column, a comment, milestones, a
  file, and risks R-01 to R-03 with mitigations, one overdue and one written in), plus R-04 on
  Vendor audit and an open R-05 on the Complete Legacy archive; monthly statuses relative to
  the current month M (Intranet refresh submitted M−2 Green and M−1 Yellow, Vendor audit an M
  draft only, Legacy archive's M−1 Locked); a Finalised M−3 monthly report whose one project
  ("Old intranet", id 99) and risk R-09 no longer exist; Avery Park (id 7) as the current
  user, in the "Report Managers" group (50) — `?reportGroup=other` leaves Avery out,
  `?reportGroup=none` has no group; and exposes `window.__provider`, whose switches fail writes (`failDeletes`, `failUpdates`,
  `failInserts`, `failWritesIn` for any batch touching one list, or `failDeletesIn` for one list's deletes inside an otherwise good batch),
  slow them (`writeDelays`), fail reads once a write lands (`failReadsAfterWrite`), or fail every read of one list
  (`failReadsIn`),
  `window.__ctx`, and `window.__identityProvider` (identity's fake, whose `createGroupAsync`
  also makes the site group; `failGroupCreate` fails it). The fixture also registers Fluent's icon font (served from
  `@fluentui/font-icons-mdl2`) and the theme-token bridge, as the web part does; `?host=flex`,
  `?host=grid` or `?host=page` with `&w=<px>` wraps the app in a fixed-width column that would
  otherwise size it to its content (`page` is the chain measured on a live modern page: a
  `flex: 0 1 auto` content item holding a floated section), inside the web part's own chain (its element, given `fillColumn` as the
  web part does, then ProjectDashboard's section); `frame.spec.ts` uses it to prove the app
  fills its column without overflowing and stacks at 720px. `harness.ts` also has `pending(page)`,
  whether the app's context holds unsaved changes (it detects changes first, so a property edit
  counts). The report's print window is a real popup: catch it with
  `page.waitForEvent("popup")`. No tenant, no serve. Run: `npm run test:app` (builds the Tailwind CSS first); also the last step of
  the root `npm run verify`.
- **E2E** (`tests/*.spec.ts`) — opens one of the web part pages under `SP_BASE_URL`
  (`SitePages/AdminDashboard.aspx`, `ProjectDashboard.aspx` — the tracker app —,
  `CustomerPortal.aspx` — the customer portal — and `Lab.aspx`; each page hosts its web part), scripts the Microsoft login (password + TOTP),
  and drives the web part against the live tenant. A spec picks its page with
  `dashboard.open("admin" | "project" | "lab" | "portal")`. The Lab page hosts the Lab web part (the demo
  and regression panels that are not tracker features) and renders in either skin:
  `dashboard.open("lab", { skin: "shadcn" })` deep-links the shadcn one (`?skin=shadcn`).
  **The Lab page must exist** — add `Lab.aspx` under `SitePages` with the "Speel Lab" web part
  on it once. Only the **admin** page publishes `window.pd` (the live DbContext, actions and
  `pd.conformance`), so any spec that reaches for `pd` opens `admin`. Run: `npm run test:e2e`
  (headed: `npm run test:e2e:ui`).
  - `providerConformance.spec.ts` — the `@speel/core` provider conformance suite against the
    live provider: `PW_E2E=1 npx playwright test providerConformance --project e2e-probes`.
  - `risks.spec.ts` — a risk's life on a seeded project (raise, mitigate, find in the
    register, close, delete; self-cleaning). Needs the `AddRisks` migration and the seed.
  - The e2e project lists its spec files by name in `playwright.config.ts`, anchored to the
    top of `tests/` (`tests/app/risks.spec.ts` is the app's). A new live spec joins that list;
    `PW_E2E=1 npx playwright test --project=e2e --list` shows what it picks up.
  - `folderPlacement.spec.ts` and `providerConformance.spec.ts` are the exception. They form the
    `e2e-probes` project, which `e2e` depends on, so they run first and alone. Both write Projects
    rows whose Reviewers hold raw principal ids (a group among them). While such a row exists,
    SharePoint can fail any Projects read that projects Reviewers' email with a 500 ("Cannot get
    value for projected field"), so a portfolio spec running alongside would see an empty table.
    If a probe fails, Playwright skips the rest of the e2e run.

## Layout tests

The `layout` Playwright project checks what jsdom can't: how the two table skins actually lay out
columns and text. `harness.ts` bundles a fixture with esbuild, loads it into a blank page with
the network blocked, and the specs read element boxes and line boxes (`Range.getClientRects()`).

- `tableLayout.spec.ts` renders `layout/fixture.tsx` — `V8Table` scenarios from the sample's
  installed `@speel/react`, React 17 and Fluent 8.
- `shadcnLayout.spec.ts` renders `layout/shadcnFixture.tsx` — the sample's synced shadcn
  `ShadTable`, styled by the sample's compiled Tailwind CSS (`lib/styles/speel-shadcn.css`).
  It reads the theme's spacing unit from the page rather than assuming Tailwind's default.

Between them they check: a table without bounds is as wide as its columns (no stretched last
column), `minWidth: "100%"` fills through the growing columns, `maxWidth` squeezes the shrinking
ones, spare width nothing can grow into stays empty, a dragged column stays where it is dropped,
and a table wider than its container scrolls sideways; header words never split, an over-long
word ends in "…", text never runs under the filter button, a `wrap` column grows its row, a
defaulted column is never narrower than its header needs, and only a cut-off cell gets a hover
title.

- **Run:** `npm run test:layout` here — it builds the Tailwind CSS first (`tailwind:build`); it
  is also the last step of the root `npm run verify`. It reads `@speel/react` from its `dist/`,
  so rebuild the package after changing it, and the sample's copy of the shadcn skin, so run
  `npm run sync:skin` at the root after changing the registry skin.
- **Browser:** needs Playwright's Chromium once — `npx playwright install chromium`, or
  `npm run playwright:install` (adds `--with-deps`, needs sudo) on a CI-like machine.
- **Font:** both fixtures pin Liberation Sans so canvas measurement and line breaking agree on
  every machine; Playwright's Linux dependencies install it.

## One-time machine setup

- `npx playwright install chromium` — downloads the browser binary.
- On Linux/WSL the browser also needs system libraries. If a run fails host validation
  (`libnspr4`, `libnss3`, `libasound2t64`, …): `sudo npx playwright install-deps`. The
  **unit** tests don't need any of this.

## Setup (e2e)

1. `cp .env.example .env` and fill `SP_TEST_PASSWORD` and `SP_TEST_TOTP_SEED` (the `primary`
   role's credentials), plus adjust `SP_TEST_USER` if needed.
2. Confirm `SP_LOCALHOST_MANIFEST`: start `npm run dev`, then
   `curl -sk -o /dev/null -w "%{http_code}\n" https://localhost:4321/temp/build/manifests.js`
   — use whichever `/temp/...manifests.js` path returns `200`.
3. Keep `npm run dev` running (the config reuses it; otherwise it auto-launches one).
4. `npm run test:e2e`.

## Architecture

- **`tests/helpers/`** — `env.ts` (shared config via `loadEnv`, per-role credentials via
  `loadUser(role)`) and `totp.ts` (`generateTotp` / `generateMfaCode`). Both pure + unit-tested.
- **`tests/pages/`** — Page Objects. `o365Login.page.ts` drives the (messy, multi-screen)
  Microsoft sign-in. `projectDashboard.page.ts` loads the SPFx debug bundle, waits for
  `window.pd`, and reads live data.
- **`tests/fixtures/`** — `auth.fixtures.ts` is what e2e specs import (`import { test, expect }
from './fixtures/auth.fixtures'`). It provides `role → user → workerStorageState → authPage`:
  cached auth in `.auth/<browser>-<user>.json` is reused if still valid, otherwise the worker
  logs in once (under the `authLock.ts` file lock so parallel workers sharing a role don't all
  authenticate). Chromium uses the Desktop Chrome UA so headless presents as real Chrome.

### Adding a test

```ts
import { test, expect } from "./fixtures/auth.fixtures";
// `authPage` is an authenticated SharePoint page for the default `primary` role.
test("my dashboard test", async ({ authPage }) => {
  /* ... */
});
```

### Adding a role

Add a `ROLE_ENV` entry in `tests/helpers/env.ts` (and the union member), then set
`SP_<ROLE>_USER` / `SP_<ROLE>_PASSWORD` / `SP_<ROLE>_TOTP_SEED` in `.env`. Select it per
project/test with `test.use({ role: '<role>' })`.

## Troubleshooting

- **Login selectors drift:** run `test:e2e:ui` and update selectors in `pages/o365Login.page.ts`.
  Failure screenshots land in `test-results/` and `.auth/`.
- **`window.pd` never appears:** wrong manifest URL, serve not running, or the LNA flag isn't
  matching your Chromium — see `--disable-features` in `playwright.config.ts`.
- **Auth redirect loop:** delete the `.auth/*.json` for that browser/user and re-run to refresh.
