# A live SharePoint check — design

Branch: `test/live-check`, cut from `refactor/identity-neutral-contract` (PR #178). One PR, with one
empty changeset because it edits docs pages under `packages/`. Status: awaiting approval.

## Intent

Speel is a library with no app in its repo, so nothing here runs it against real SharePoint. Its
tests use fakes, or the real PnPjs with a stubbed network. Build a small, permanent check that
signs in to a test site, loads this repo's built packages into a SharePoint page, and exercises
them there with the page's own session.

Its first job is PR #178, which made `@speel/identity` platform-neutral and moved SharePoint's
specifics into `@speel/pnpjs`. After that it is what anyone runs before trusting a change to the
SharePoint side.

**Goals**

- One command runs every check, passes twice in a row and leaves nothing on the site.
- Checks run on the path consumers run: the built `dist`, wired as an SPFx app wires it, with
  PnPjs's own retries, request digest and caching. None of those is stubbed or switched off.
- A check that fails because SharePoint differs from our assumption is a result. It is reported
  with evidence, never adjusted until it passes.
- The repo stands alone: its own sign-in code, dependencies and configuration.

**Non-goals**

- Running in CI, or from `test` or `verify`. It needs credentials and a live tenant.
- Testing `@speel/react`, or anything rendered, for now. The folder sits at the repo root so that
  it can be added later without moving anything.
- What a restricted user sees. The test tenant has credentials for one account, a site owner.
  Other people are listed on the site, which the conformance suite relies on.
- Fixing what it finds. Problems in #178's code go to #178's branch; others become issues.

**Anti-goals**

- A check that passes because it switched off the behavior a real app would meet.
- Any run that can change the web's own permissions, or lock the account out of what it made.

## Approaches

1. **Inject a bundle into a stock SharePoint page.** Picked. No package, no dev server and no app
   catalog, and it tests the working tree. The proof below shows it works.
2. **A small SPFx web part.** The most faithful host, but it brings back the SPFx toolchain, a
   deployed package and a localhost server, all of which this repo removed on purpose. The proof
   closes most of the gap, because PnPjs's `SPFx` behavior needs only a page context, and stock
   pages publish one.
3. **Call SharePoint from Node with a token.** Simplest to run, but it needs an app registration
   and skips the browser, so none of its fetch, cookies, HTTP cache or digest is tested.

## What the proof showed

A throwaway script ran against the test site on 2026-12-30, with `@pnp/sp` 4.20.0.

- SharePoint's content policy blocks an injected script. With `bypassCSP: true` it runs.
- `/_layouts/15/viewlsts.aspx` publishes `_spPageContextInfo`, with the web URL, a form digest and
  its timeout. That is all PnPjs's `SPFx` behavior reads, so
  `useSharePoint({ pageContext: { web, legacyPageContext } })` works there as in a web part.
- A read, a write and a `$batch` worked through `useSharePoint` and `useSharePointIdentity`, and a
  schema read through `useSharePointSchema`. No package code had to change.
- **PnPjs re-sends a request whose answer was lost**, up to three sends in all, writes included.
  It does so for a network error at once, and for 429, 503 and 504 after a wait. Both `SPFx` and
  `SPBrowser` install this. Dropping the answer after SharePoint had applied the batch gave:

| Save                      | First answer lost                             | All three answers lost                               |
| ------------------------- | --------------------------------------------- | ---------------------------------------------------- |
| break + grant on one item | applied twice, right end state, `applied: 2`  | applied three times, every operation `unknown`       |
| core insert               | 2 entities became 4 rows, reported as success | 1 entity became 3 rows, `TypeError: Failed to fetch` |

Duplicated inserts are a property of PnPjs's re-send on a lost answer. They have not been a problem
in practice, so this is documented for apps that cannot tolerate one, and is not treated as a
failure here.

## Layout

```
test/live/
  README.md              setup, the command, what it creates, cleaning up by hand
  .env.example           contoso values
  playwright.config.ts
  vitest.config.ts       the helpers' unit tests
  tsconfig.json
  fixtures/              sign-in, its file lock, and the scratch area
  pages/                 the Microsoft sign-in page object
  helpers/               env, one-time codes, bundling, redaction, the write guard
  browser/               the code bundled into the page
  checks/                the Playwright specs, one folder per area: identity, core, later react
```

- It is a plain folder, not a workspace package. Changesets keeps every `@speel/*` package in one
  release group and the release script reads `packages/`, so a new package would be drawn into
  both for no benefit.
- `@playwright/test`, `esbuild`, `dotenv` and `otplib` become dev dependencies of the root, beside
  the tools the folder already gets by hoisting and now declares: `vitest`, `typescript`,
  `@pnp/sp`. No published package gains a dependency or a file.
- `npm run test:live` runs a small Node script. It builds core, identity, migrations and pnpjs in
  that order, then starts Playwright and passes its output through redaction. Arguments after `--`
  reach Playwright, so one spec can be run alone.
- `npm run test:live:unit` type-checks the folder and runs its helpers' `*.test.ts` files with
  vitest. It is offline and needs only the built packages, so `verify` runs it after the build. Its
  vitest config picks up `*.test.ts` alone, and the Playwright specs are `*.spec.ts`.
- `tsconfig.json` extends the root's base, with its strict settings and its `Bundler` resolution,
  which PnPjs's typings need.
- `browser/` imports the packages by name, so the bundle holds the `dist` an app would get. It
  puts one typed object on `window`. Specs import that type only, so `page.evaluate` calls are
  type-checked and the two sides exchange plain data.

## Sign-in and secrets

Adapted from an existing Playwright suite that is hardened against Microsoft's real sign-in: the
page object, the role and storage-state fixture, the file lock, and the env and one-time-code
helpers. The repo keeps its own copies.

- Configuration is `SP_BASE_URL`, `SP_TEST_USER`, `SP_TEST_PASSWORD` and `SP_TEST_TOTP_SEED`, from
  `test/live/.env`. `DOTENV_CONFIG_PATH` points elsewhere, which a git worktree needs because
  ignored files are not shared between checkouts.
- `.env`, `.auth/`, `playwright-report/` and `test-results/` are git-ignored at any depth before
  any of them exists. `.env.example` stays tracked.
- A session counts as signed in only when `/_api/web/currentuser` answers 200. An expired session
  otherwise looks valid.
- Sign-in lands on `/_layouts/15/viewlsts.aspx`, which every site has.
- **The `list` reporter only, with traces off.** Playwright names a `fill` step after the text it
  typed, so an HTML or JSON report, or a trace, could hold the password.
- **A failed `fill` prints the text it typed**, under any reporter. So a sign-in failure is rethrown
  naming the step only, without Playwright's message, once its page is closed.
- Everything else goes through the script's redaction, Playwright's own errors included. It
  replaces the host, username, password and one-time-code seed wherever they appear.
- The page object and the fixture both log the username today; that goes. Session files are named
  after the role, not the account.
- Failure files, such as a screenshot or Playwright's `error-context.md`, can show the tenant and
  the account. They stay local and git-ignored.

## The page

- `Desktop Chrome` device, because Microsoft serves headless Chrome a different sign-in.
- `bypassCSP: true` for the injection. `serviceWorkers: "block"`, because requests a service
  worker handles are invisible to Playwright's counting and blocking.
- Wiring goes through `useSharePoint(context)`, `useSharePointIdentity(context)` and
  `useSharePointSchema(context)` with a context built from `_spPageContextInfo`. This replaces
  `SPBrowser`, which no SPFx app uses.
- **Checks that block or alter requests use their own page.** Playwright turns the HTTP cache off
  on a page with routing, which would hide the stale reads that check 1 is about.
- Counts of requests are counts of distinct `$batch` bodies, with the number of sends recorded
  beside them. A re-send is PnPjs doing its job, not a second batch.

## Safety on the site

- Everything created is titled `SpeelLive-<timestamp>…`. One worker-scoped fixture first deletes
  anything left from an earlier run, by that exact pattern, then creates the scratch area, and
  always deletes it, also after a failure. Two runs at once are not supported.
- What is created is recorded as it is made, so teardown covers a half-finished setup. Teardown
  uses raw REST, not the code under test, and fails the run if anything with the prefix remains.
- Lists are deleted, not recycled.
- **Every scratch list that sees a grant gets unique permissions first**, copied from the web. A
  grant on an item that inherits lands on its nearest parent with its own permissions, so
  a mistake then stops at the scratch list and cannot reach the web.
- **The page refuses to write permissions on the web.** A wrapper around `fetch` throws on a
  request, alone or inside a `$batch`, that would break, reset, grant or revoke on the web, or
  create, edit or delete a permission level. It is a pure function with unit tests.
- Every plan grants the site's Owners group Full Control, so removing the caller's own leftover
  assignment cannot lock the account out of its own list.
- Only the signed-in account is ever added to a group.

## Checks

Results are verified through raw REST with `cache: "no-store"`. Each check creates its own rows.

**Role assignments**

1. `.expand((x) => x.RoleAssignments)` on a list read is one request, and gives the same members
   and roles as `permissions.for(row).securable()` and as REST, for an inheriting and a unique row.
   Whether a second expand read right after a permission change is stale is recorded.
2. `assignments()` on `root()` and on `list(title)` matches REST.
3. A type bound to its list by id: permission questions and grants reach the right list.

**Break, grant, clean up**

4. `applySecurables` on an inheriting item, with a plan that does not name the caller: afterwards
   the item is unique, holds exactly the plan, the caller's automatic Full Control is gone, and a
   second `diffSecurable` says `matches`.
5. `breakInheritance({ resetDescendants: true })` on a list makes an item with unique permissions
   inherit again; `false` leaves it alone. This uses two lists that still inherit from the web,
   because breaking a list that is already unique may do nothing. They see breaks only, copying
   the existing assignments, and never a grant. What `true` does on an already-unique list is
   recorded as well.

**Roles SharePoint manages itself**

6. The raw `roledefinitions` are read, and `Name`, `RoleTypeKind` and `Hidden` recorded for Limited
   Access, Web-Only Limited Access and any `System.*` level. Asserted: Limited Access is kind 1.
   Reported: whether `Hidden` identifies them all, which could replace the English name list.
7. A scratch group is granted a role on one item. The level that appears for it on the list and on
   the web is recorded. `diffSecurable` on the list with `ignoreRoles: SYSTEM_ROLES` does not
   report it, and with `[]` does. After the item and the group are deleted, what remains is
   recorded.
8. "Limited Access" is granted directly, in the same save as an ordinary grant. Expected:
   `IdentitySaveException` with one `failed` entry carrying SharePoint's message, and the ordinary
   grant applied.

**Permission questions**

9. `effectivePermissions()` on the web, the list and an item matches the raw mask, and the four
   neutral names agree with their SharePoint pairs.

**Saving in batches, as PnPjs sends them**

10. More than 100 operations in one save go out as two `$batch` requests, in order, and all apply.
11. The second `$batch` never gets through, however often PnPjs sends it: `applied` is 100, its
    operations are `unknown`, and a third request is never sent, its operations being `notSent`.
12. The second `$batch` reaches SharePoint and every answer is lost: the operations are `unknown`,
    and REST shows they applied.
13. Only the first answer is lost: PnPjs re-sends, the save succeeds, and the item ends as planned
    although SharePoint applied the batch twice.
14. SharePoint answers 429 with `Retry-After` once: the save waits, succeeds and applies once.
15. An abort between two batches: `SaveAbortedException`, and what was not sent is still pending.
    The test holds the first answer until it has fired the signal, so the timing is exact.

**Groups**

16. `groups.associated()` returns the web's three groups. `groups.create` with an owner,
    `addMember`, `groupsFor` and `isMember` work, and groups carry `OwnerId` and `PrincipalType` 8.

**Core**

17. The provider conformance suite. The spec pins the count, 37, and also compares the results
    with the suite's own case names. Its lists and columns are provisioned with
    `SharePointSchemaProvider`, which runs that live too. It writes the ids of two people the site
    already lists into person columns of scratch rows, and fails with a clear message on a site
    that lists fewer than two with an email.
18. What a re-send leaves behind: an insert, an update and a delete are saved with their first
    answer lost, and the rows and what the app was told are recorded. Nothing about the outcome is
    judged. It supplies the facts for the documentation. The insert is known to duplicate; the
    other two have not been tried, and a re-sent update carries the old ETag, so it may be reported
    as a conflict although it landed.

**A known problem**

19. If SharePoint refuses a break, later grants on that item are still sent and land on its parent.
    The break is redirected, in transit, to an item that does not exist, and the check asserts that
    the scratch list gained no grant. It is expected to fail.

**Known failures** are marked with Playwright's `test.fail()` and a comment saying why, with the issue
if there is one. The run
stays green, and the check turns red the day the problem is fixed, so the mark gets removed. Only a
confirmed problem that someone has decided not to fix here is marked. A new surprise stays red until
it has been reported.

## Documentation

- `test/live/README.md`, as described above.
- `packages/speel-pnpjs/README.md`: a short note that PnPjs re-sends a request whose answer was
  lost, so an insert can be stored more than once. An app that cannot tolerate that reads back
  after saving and looks for repeats. Ordinary apps need do nothing.
- `packages/speel-core/docs/providers.md`: how the suite is run live, and its result.
- `packages/speel-pnpjs/docs/identity.md`: the hedged sentences become statements, or are
  corrected, once a check has settled them: the direct grant of Limited Access, the kinds of the
  other system roles, and `resetDescendants` where it is described. Request batching gains a note
  that PnPjs re-sends, so `unknown` means every send was lost.

## Done when

- Every check has run, twice in a row, with nothing left on the site.
- `npm run verify` and `npm run format:check` pass, and neither starts a live run.
- The findings are reported with evidence, together with what one account cannot show.

## Left to the builder

- Names and boundaries inside `browser/` and `helpers/`, and how checks are split into files.
- How many scratch lists there are and how rows are shared, within the safety rules. SharePoint
  throttles after several full runs in an hour, so fewer requests is better.
- Timeouts.
