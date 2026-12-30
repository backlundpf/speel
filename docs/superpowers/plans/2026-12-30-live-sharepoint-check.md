# Live SharePoint check: implementation plan

> For agentic workers: use superpowers:executing-plans (or subagent-driven-development), task by task.

**Goal:** `npm run test:live` runs speel's built packages inside a real SharePoint page and verifies them through raw REST.

**Architecture:** Playwright signs in, opens a stock SharePoint page and injects an esbuild bundle. The bundle wires speel with `useSharePoint(context)`, as an SPFx app does. Node drives it, checks the results over REST and cleans up.

**Tech:** Playwright, esbuild, dotenv, otplib, vitest. All root dev dependencies.

**Spec:** `docs/superpowers/specs/2026-12-30-live-sharepoint-check-design.md`, on branch `test/live-check`

## What changes from the approved spec

- Check 19 (refused break) and the "known failures" section are removed, per your answer. No issues are filed.
- Checks 1 to 18 stay. Check 18 records what a re-send leaves behind and never fails over it.

## Rules for every task

- No tenant, site, account or app name in anything committed or printed.
- Nothing in PnPjs is stubbed or switched off. To lose a request, block every send of it.
- Never write permissions on the web itself. Only `SpeelLive-<timestamp>` things are created, and all are deleted.
- A check that disagrees with SharePoint stays red and is reported. It is not adjusted to pass.
- Live runs are serial, outside the sandbox, and limited to the spec being worked on until Task 8.
- Copied files come from the existing suite, which is read and never edited.
- Each task ends with `npm run format:check`, `npm run test:live:unit` and a commit.

## Review focus: likely trouble the spec does not spell out

- A missing `.env` value: name every missing variable and stop before opening a browser (Task 1).
- A secret split across two chunks of output, or URL-encoded: still redacted (Task 1).
- Microsoft changes its sign-in page: the error names the step and never holds the password (Task 2).
- The run is killed halfway: the next run removes the leftovers first (Task 3).
- SharePoint throttles teardown: it waits and retries rather than leaving lists behind (Task 3).

## Task 1: Folder, helpers and offline tests

- [ ] Copy this plan to `docs/superpowers/plans/2026-12-30-live-sharepoint-check.md` and make the spec change above.
- [ ] Git-ignore `.env`, `.auth/`, `playwright-report/` and `test-results/` before anything else.
- [ ] Add the root dev dependencies, `test/live/tsconfig.json`, `vitest.config.ts` (`*.test.ts` only) and `.env.example`.
- [ ] Write failing tests, then the helpers in `test/live/helpers/`:
  - `env.ts`: `loadEnv(source?) → { siteUrl }`, `loadUser(role, source?) → { username, password, totpSeed }`. One error lists all missing names.
  - `totp.ts`: `generateTotp(seed)`. Spaces in the seed are ignored.
  - `redact.ts`: `redact(text, secrets)` and `redactLines(stream, secrets)`. Covers host, site path, username, password and seed, plain and URL-encoded, buffered by line.
  - `guard.ts`: `forbiddenWrite(url, method, body?) → string | null`. Refuses break, reset, grant or revoke on the web and any write to `roledefinitions`, alone or inside a `$batch`. Allows the same on a list or item, and all reads.
- [ ] Add `test:live:unit` (vitest, then tsc) and call it from `verify`, after the build.

## Task 2: Sign-in

- [ ] Copy only the four `SP_*` values the suite needs into `test/live/.env`, without printing them.
- [ ] Port `pages/o365Login.page.ts`, `fixtures/authLock.ts` and `fixtures/auth.ts`. Remove every log of the username or URL. Name session files by role.
- [ ] Add `signInStep(name, fn)`, which rethrows as `Sign-in failed at: <name>`. Unit test: the inner error holds a password and the outer one does not.
- [ ] Add `playwright.config.ts`: one worker, no retries, `list` reporter, traces off, Desktop Chrome, `bypassCSP`, service workers blocked.
- [ ] Add `run.mjs` and `test:live`: check the env, build core, identity, migrations and pnpjs, run Playwright, redact its output, keep its exit code.
- [ ] Live: `checks/smoke.spec.ts` gets 200 from `/_api/web/currentuser`, once with a fresh sign-in and once with the saved session.

## Task 3: The bundle and the scratch area

- [ ] `helpers/bundle.ts`: `bundle() → Promise<string>`. `browser/index.ts` puts a typed `LiveApi` on `window`, builds the context from `_spPageContextInfo` and wraps `fetch` with the guard.
- [ ] `fixtures/rest.ts`: `get(path)` and `post(path, body?, headers?)` from Node, guarded, with waits on 429.
- [ ] `fixtures/scratch.ts`: `scratch.list(name, { unique })` and `scratch.group(name)`, created on demand and recorded. It sweeps old leftovers at the start, always deletes at the end, and fails if anything remains.
- [ ] Live: one read, one write and one `$batch`. Then throw on purpose and confirm the site is clean. Then kill a run and confirm the next one sweeps up.

## Task 4: Reading permissions, roles and groups

- [ ] `checks/identity/assignments.spec.ts`: checks 1, 2 and 3. Request counting stays on a page without routing.
- [ ] `checks/identity/roles.spec.ts`: check 6. Assert Limited Access is kind 1, and record the other kinds and `Hidden`.
- [ ] `checks/identity/questions.spec.ts`: check 9, with the expected names worked out from the raw mask.
- [ ] `checks/identity/groups.spec.ts`: check 16. Only the signed-in account is ever added.

## Task 5: Changing permissions

- [ ] `checks/identity/reconcile.spec.ts`: check 4. Every plan grants the Owners group Full Control.
- [ ] `checks/identity/inheritance.spec.ts`: check 5, on two lists that inherit, with breaks only.
- [ ] `checks/identity/systemRoles.spec.ts`: checks 7 and 8. Record the level that appears, and SharePoint's status and message.

## Task 6: Saving in batches, as PnPjs sends them

- [ ] `helpers/batches.ts`: `interceptBatches(page, decide)`. It groups re-sends of one batch by body, counts sends, and lets a test pass, block, lose the answer, answer 429 or hold.
- [ ] `checks/identity/batching.spec.ts`: checks 10 to 15, on one list of 101 items and a page of its own. Assert `applied`, each `outcome`, distinct batches and sends (three when every one is lost).

## Task 7: Core

- [ ] `browser/conformance.ts`: the harness, with raw REST for principals and read-back. Its lists come from `SharePointSchemaProvider`.
- [ ] `checks/core/conformance.spec.ts`: check 17. All 37 cases, in order, matching the suite's own names.
- [ ] `checks/core/resend.spec.ts`: check 18. Record the rows and what the app was told for an insert, an update and a delete.

## Task 8: Prove it, document it, hand over

- [ ] Run everything twice in a row. Confirm over REST that nothing with the prefix remains.
- [ ] Write `test/live/README.md`. Update pnpjs's README (re-sends), its `identity.md` (what the checks settled) and core's `providers.md`.
- [ ] Add an empty changeset. Run `npm run verify`, `npm run format:check`, and `npm pack --dry-run` for pnpjs. Scan the diff for private names.
- [ ] Get one fresh review of the whole branch and fix what it finds.
- [ ] Report the findings with evidence, and what one account cannot show. A bug in #178 comes to you before I touch that branch. Ask before pushing or opening the PR.

## How to run it

- I recommend I build this myself in this session, with one independent review at the end. The tasks share the same fixtures, and one test account means the live runs cannot overlap anyway.
- The alternative is a fresh agent per task with a review after each. It is more thorough and costs more.
- Starting this plan also approves its live runs: repeated single-spec runs, then two full ones, creating and deleting only `SpeelLive-…` lists and groups.
- The `.env` copy lives in this worktree. Your main checkout needs its own copy after the merge, once the ignore rule is there.
