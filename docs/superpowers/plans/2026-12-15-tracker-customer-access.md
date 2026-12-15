# Project tracker 4a: customer access — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Customers can read their own projects and nothing else, enforced by SharePoint folder/item permissions that site admins provision and repair from Admin.

**Architecture:** Four small, general speel additions (folder id lookup; group owner; securable snapshot read for any resource; form create folder), then the sample: model + migration, a pure `access/` module of desired-state builders, a provisioning/check service on identity's reconcile engine, an Admin section, placement of every create under a customer project, draft permission sync, and one live e2e spec that asks SharePoint a probe user's effective permissions.

**Tech Stack:** TypeScript, vitest (packages), Playwright (sample `unit`/`app`/`e2e` projects), SPFx 1.22 + Fluent v8, PnPjs.

**Spec:** `docs/superpowers/specs/2026-12-15-tracker-customer-access-design.md` (parent: `docs/superpowers/specs/2026-12-08-project-tracker-app-design.md`)

## Global Constraints

- Public repo: no real customer/org/tenant names anywhere (code, tests, docs, commits). Seed/test names: `contoso`, "Probe Customer", etc.
- Every PR touching `packages/` has a changeset; never `major`; new API = `minor`. One changeset per package change is fine; all `@speel/*` are a fixed group.
- `SpeelUIAdapter` gets no new required members.
- Package dist imports carry `.js` (NodeNext); `npm run verify` includes `check:node-esm`.
- Topic pages keep four H2s, 100–250 lines. `speel-identity/docs/permissions.md` is at 250: make room (tighten prose) rather than exceed.
- Stage files by name; commit trailers: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01NBfPDb2ZXEZudjYKsrLnCG`.
- After any `packages/*` change, rebuild that package's dist (`npm run build --workspace packages/<pkg>`) before sample tests; sample must pass `npm run build:check`.
- Do NOT start the SPFx serve or run live (`PW_E2E=1`) tests; the owner authorises live runs separately. Write the live spec; leave running it to the controller.
- Folder name: `customer-<CustomerId>`. Group title: `<Customer Title> (customer)`. Team group = the web's associated Members group; it must hold **Full Control** on the web.
- Customer-visible lists: Projects, Programs, Tasks, Milestones, ProjectStatuses, ProjectArtifacts. Internal-only: Risks, Mitigations, TaskComments, MonthlyReports, ReportProjects.
- App page: `ProjectDashboard.aspx` in the Site Pages library (one constant).

## Review Focus

1. Re-running "Set up access" on an already-correct customer stages **zero** operations (idempotence), and on a drifted folder converges it — no grant may ever land on a still-inheriting securable (it would widen the parent).
2. A customer project created through every path (project form, task/milestone forms, status start, artifact upload with and without a subfolder) lands in `customer-<id>`; an internal project's records stay at the root.
3. Status transitions Submitted→Draft (withdraw) and Draft→Submitted each leave the status item in the right state; finalise/reopen (Submitted⇄Locked) stage nothing.
4. A group-owner failure after the group exists never reports the create as failed (a retry would hit "name taken").
5. A document form's Folder input cannot escape the base folder (`..`, leading `/`).

---

### Task 1: core + pnpjs — `DbSet.getFolderIdAsync`

**Files:**

- Modify: `packages/speel-core/src/providers/ISharePointProvider.ts` (IFileSystem), `packages/speel-core/src/providers/capabilities.ts` (member list), `packages/speel-core/src/DbSet.ts` (beside `ensureFolderAsync`), `packages/speel-core/src/testing/FakeStorageProvider.ts`, `packages/speel-core/src/testing/conformance/providerConformance.ts`, `packages/speel-pnpjs/src/SharePointFileSystem.ts` (+ delegation in `SharePointProvider.ts` if that is how the others are wired), `packages/speel-core/docs/files.md`
- Test: `packages/speel-core/test/unit/fakes/FolderProvider.test.ts`, a new `packages/speel-core/test/unit/DbSet.getFolderId.test.ts`, pnpjs unit test beside the existing folder tests
- Create: `.changeset/folder-id-lookup.md` (`@speel/core`, `@speel/pnpjs`: minor)

**Interfaces:**

- Produces: `DbSet<T>.getFolderIdAsync(folderPath: string): Promise<number | null>`; `IFileSystem.getFolderIdAsync(list: IListHandle, listRelativePath: string): Promise<number | null>`.

- [ ] **Step 1: failing tests** — `DbSet.getFolderId.test.ts`: after `ensureFolderAsync("a/b")`, `getFolderIdAsync("a/b")` and `getFolderIdAsync("/a/b/")` return the same positive integer; `getFolderIdAsync("a")` returns a different positive integer; `getFolderIdAsync("missing")` returns `null`; `getFolderIdAsync("")` and `"a/../.."` throw `InvalidOperationException`; two calls for one path return the same id. Fake test: ids are stable across `renameFolderAsync` (the folder keeps its item).
- [ ] **Step 2:** run `npx vitest run test/unit/DbSet.getFolderId.test.ts` in `packages/speel-core` — expect FAIL (not a function).
- [ ] **Step 3: implement.** DbSet normalizes like `ensureFolderAsync` (root → throw), `requireFileSystem(..., "getFolderIdAsync()")`. Fake: allocate a folder item id from the list's item-id counter when a folder path is created (each level), keep it in a `Map<path, id>` per list, move entries on rename, drop on delete. pnpjs: `getFolderByServerRelativePath(`${rootUrl}/${path}`).listItemAllFields.select("Id")()`; a 404 / missing folder → `null`; other errors throw. Add a conformance case: ensure then lookup returns a number, a missing path returns `null`.
- [ ] **Step 4:** tests pass; `npx vitest run` in core and pnpjs all green.
- [ ] **Step 5: docs** — `files.md` "Direct file and folder operations": one example line + one sentence ("the folder's list-item id, for anything that takes an item: permissions, for one"). Changeset.
- [ ] **Step 6: commit** `feat(core): getFolderIdAsync resolves a folder's item id`.

### Task 2: identity + pnpjs — group owner

**Files:**

- Modify: `packages/speel-identity/src/IIdentityProvider.ts`, `GroupManager.ts`, `errors.ts`, `index.ts`, `testing/FakeIdentityProvider.ts`; `packages/speel-pnpjs/src/identity/SharePointIdentityProvider.ts`; `packages/speel-identity/docs/identity.md`
- Test: identity GroupManager tests (existing file for `create`), pnpjs identity provider test
- Create: `.changeset/group-owner.md` (`@speel/identity`, `@speel/pnpjs`: minor)

**Interfaces:**

- Produces: `IIdentityProvider.setGroupOwnerAsync(groupId: number, ownerPrincipalId: number): Promise<void>`; `groups.create(title, opts?: { description?: string; owner?: PrincipalRef }): Promise<SiteGroup>`; `groups.setOwner(group: GroupRef, owner: PrincipalRef): Promise<void>` (immediate); `class GroupOwnerNotSetException extends Error { readonly group: SiteGroup; readonly cause: unknown }` exported from `@speel/identity`. Fake records `setGroupOwner:<groupId>:<ownerId>` in `calls` and sets the group record's `OwnerId`; it can be told to fail it (follow the fake's existing failure-injection pattern, or add `failNext(op)` if none).

- [ ] **Step 1: failing tests** — `create("X", { owner: "Owners" })` returns the group and the fake's calls end with `createGroup:X`, `setGroupOwner:<x>:<ownersId>`; the returned group's `OwnerId` is the Owners group id. Without `owner` no `setGroupOwner` call. Owner step failing: `create` rejects with `GroupOwnerNotSetException` whose `group.Title === "X"`, and the fake holds group X (so a retry of `setOwner` works and a retry of `create` would clash). `setOwner(existingGroup, 7)` calls the provider once.
- [ ] **Step 2:** run — FAIL.
- [ ] **Step 3: implement.** pnpjs: `this.sp.web.siteGroups.getById(groupId).setUserAsOwner(ownerPrincipalId)` (works for a group principal id too). Resolve `owner` through `resolver.principalId`.
- [ ] **Step 4:** identity + pnpjs suites green.
- [ ] **Step 5: docs** — `identity.md` Groups paragraph: `create`'s `owner` option, `setOwner`, and the exception (2–4 sentences). Changeset.
- [ ] **Step 6: commit** `feat(identity): set a group's owner at create or later`.

### Task 3: identity + pnpjs — `securable()` for any resource

**Files:**

- Modify: `packages/speel-identity/src/IIdentityProvider.ts`, `PermissionManager.ts` (`ResourcePermissions`), `testing/FakeIdentityProvider.ts`; pnpjs identity provider; `packages/speel-identity/docs/permissions.md`
- Test: PermissionManager tests; reconcile tests (one round trip: `securable()` → `diffSecurable`)
- Create: `.changeset/securable-read.md` (`@speel/identity`, `@speel/pnpjs`: minor)

**Interfaces:**

- Produces: `ResourcePermissions.securable(): Promise<ISecurable>` — `{ HasUniqueRoleAssignments: boolean; RoleAssignments: SPRoleAssignment[] }` in the same wire shape the entity expand carries, so `diffSecurable`/`planOperations`/`applySecurables` accept it unchanged. Provider: `getSecurableAsync(resource: ResolvedResource): Promise<Record<string, unknown>>` returning `{ HasUniqueRoleAssignments, RoleAssignments }`. Fake: seeded per resource (reuse the shape `seedSecurable` uses; add a resource-keyed seed if needed) and updated by applied break/grant/revoke/reset so a second diff reads "matches".

- [ ] **Step 1: failing tests** — for `itemIn("Projects", 5)` seeded unique with Owners→Full Control: `securable()` returns `HasUniqueRoleAssignments: true` and that assignment; `diffSecurable(await securable(), desired)` with the same set is `"matches"`. For `list("Tags")` inheriting: `HasUniqueRoleAssignments: false`. For `web()`: works. After `applySecurable` of a plan built from the diff, a fresh `securable()` diffs `"matches"` (fake).
- [ ] **Step 2:** run — FAIL.
- [ ] **Step 3: implement.** pnpjs: on the resolved securable (`web`, `lists.getByTitle`, `items.getById`) select `HasUniqueRoleAssignments` and expand `RoleAssignments/Member,RoleAssignments/RoleDefinitionBindings` in one request.
- [ ] **Step 4:** suites green.
- [ ] **Step 5: docs** — permissions.md "Reconciling": one sentence + one line showing `diffSecurable(await identity.permissions.for(list("Tags")).securable(), desired)`; stay ≤250 lines. Changeset.
- [ ] **Step 6: commit** `feat(identity): read any resource's securable snapshot`.

### Task 4: react — create forms place the item in a folder

**Files:**

- Modify: `packages/speel-react/src/form/useEntityForm.tsx` (`EntityFormOptions.folder`, `composeAddOptions`), the surface form variant props + `SurfaceManager.tsx` pass-through + `FormRequest` (`surface/SurfaceManager.tsx`), `SpeelEntityForm`/document form props if they enumerate options; `packages/speel-react/docs/forms.md` (or whichever page documents `showForm` options)
- Test: `packages/speel-react/test/` beside existing useEntityForm/showForm create tests
- Create: `.changeset/form-folder.md` (`@speel/react`: minor)

**Interfaces:**

- Produces: `folder?: string | ((entity: T) => string | undefined)` on `EntityFormOptions`, `FormRequest`, `DocumentFormRequest`. Create mode only (ignored in edit). Resolved at submit **after** the form's values are applied to the entity. Composition: `base` alone → `{ folder: base }`; base + Folder input `x` → `{ folder: `${base}/${x}` }`; input alone → today's behaviour. An input containing `..` segments or resolving outside the base is a form error on the Folder field ("Choose a folder inside …"), not a save.

- [ ] **Step 1: failing tests** — `showForm({ mode: "create", folder: "c-1", entity })` submit → the fake provider's insert lands in folder `c-1`. Function form receives the entity with the typed values (`folder: (e) => e.Kind === "A" ? "a" : undefined`). Document form with `folder: "c-1"` and Folder input `Specs/2026` → upload path `c-1/Specs/2026`. Input `../x` → field error, nothing saved. Edit mode with `folder` → update only, no folder.
- [ ] **Step 2:** run — FAIL.
- [ ] **Step 3: implement** in `composeAddOptions` (getAddOptions' own folder, if any, is the base when `folder` is absent — keep current precedence otherwise).
- [ ] **Step 4:** `npx vitest run` in speel-react green; `npm run registry:build && npm run check:skin` unaffected (no skin change expected).
- [ ] **Step 5: docs + changeset.**
- [ ] **Step 6: commit** `feat(react): create forms can place the new item in a folder`.

### Task 5: sample model + migration

**Files:**

- Modify: `samples/spfx-sample/src/entities/Customer.ts`, `Project.ts`, `src/speel/ProjectDashboardContext.ts`, the project form config (ProjectsScreen / project form field options) and program form config
- Create: migration via `npm run migrations:add -- AddCustomerAccess` in `samples/spfx-sample` (follow `20261210T1648_AddReports.ts`)
- Test: sample `tests/unit` model/validation tests (follow existing project validation tests)

**Interfaces:**

- Produces: `Customer.Group: Principal | null` + `GroupId: number | null` (User field, groups allowed — migrations' User fields already set `UserSelectionMode` 1); `Project.Customer: Customer | null` + `CustomerId: number | null` (lookup to Customers, optional, display "Customer").

- [ ] **Step 1: failing tests** — validation: project with Customer 1 and a Program whose CustomerId is 2 → error naming Program; Customer 1 + Program of customer 1 → ok; Customer 1 + no Program → ok; no Customer + any Program → ok. Edit-mode project form has Customer read-only; Program form edit has Customer read-only. Project form's Program picker offers no inline create.
- [ ] **Step 2:** run (`npx playwright test --project=unit <file>` in the sample) — FAIL.
- [ ] **Step 3: implement**; generate the migration; check the generated `model-snapshot.json` diff contains only the two new fields.
- [ ] **Step 4:** sample `unit` + `app` projects green; `npm run build:check`.
- [ ] **Step 5: commit** `feat(tracker): customers have a group; projects have a customer`.

### Task 6: sample `access/` — desired-state builders (pure)

**Files:**

- Create: `samples/spfx-sample/src/app/access/accessModel.ts`, `samples/spfx-sample/tests/unit/accessModel.test.ts`

**Interfaces:**

- Produces (all pure, no speel runtime): `CUSTOMER_VISIBLE_LISTS: readonly string[]`; `APP_PAGE = "ProjectDashboard.aspx"`; `customerFolder(customerId: number): string` → `customer-<id>`; `customerGroupTitle(title: string): string` → `<title> (customer)`; `folderFor(p: { CustomerId?: number | null }): string | undefined`; `customerFolderDesired(team: PrincipalLike, owners: PrincipalLike, group: PrincipalLike): DesiredPermissions` (unique; team FC, owners FC, group Read); `statusDesired(state: StatusState, team, owners): DesiredPermissions` (Draft → unique team FC + owners FC; Submitted/Locked → `{ inherits: true }`); `sharedDesired(web: RoleAssignment[], customerGroups: PrincipalLike[], role: "Read" | "Contribute"): DesiredPermissions` (unique; the web's assignments minus system roles, plus each group with `role`); `relativeToCustomer(fileDirRef, listRoot, customerId)` for the Files tab display.

- [ ] **Step 1: failing tests** for each builder with concrete principals (team id 5, owners id 3, group id 40): exact assignment sets; `folderFor({CustomerId: 7})` = `customer-7`, `folderFor({CustomerId: null})` = `undefined`; `sharedDesired` drops "Limited Access" and keeps existing web assignments.
- [ ] **Step 2–4:** FAIL → implement → PASS (`--project=unit`).
- [ ] **Step 5: commit** `feat(tracker): customer access desired-state builders`.

### Task 7: provisioning + check service

**Files:**

- Create: `samples/spfx-sample/src/app/access/customerAccess.ts`, `samples/spfx-sample/src/app/access/SitePagesContext.ts` (a small admin-only `IdentityDbContext` mapping `SitePage extends SpeelDocument` → `toList("Site Pages")`; NOT registered with migrations), `samples/spfx-sample/tests/app/customerAccess.test.ts` (fake storage + `FakeIdentityProvider`)

**Interfaces:**

- Consumes: Tasks 1–3, 6.
- Produces:
  - `type AccessState = "not-set-up" | "set-up" | "drifted"`; `interface SecurableCheck { name: string; report: SecurableReport }`; `interface CustomerAccessReport { customer: Customer; state: AccessState; checks: SecurableCheck[] }`.
  - `checkCustomerAccessAsync(ctx, identity, sitePages, customer): Promise<CustomerAccessReport>` — reads only.
  - `setUpCustomerAccessAsync(ctx, identity, sitePages, customer): Promise<CustomerAccessReport>` — ensures group (title per Task 6, `owner` = associated Owners; `GroupOwnerNotSetException` → `setOwner` retry once, else report), saves `Customer.Group`, `ensureFoldersAsync` in each customer-visible list, `getFolderIdAsync`, builds desired states for: each folder, the Customer row (entity expand), Tags / shared-views list / `Speel User Settings` (`sharedDesired`, Read/Read/Contribute, over **all** set-up customers' groups), the app page (`sharedDesired` Read), the web (team group holds Full Control — grant-only, never revoke others), and every status item in the customer's folders (`statusDesired` by `State`); diffs each with `securable()`/entity snapshot; applies all drifted plans in ONE `applySecurables`; returns the post-apply report.
  - `setUpAllAsync(...)` runs the shared securables once and each customer in turn.
  - `syncStatusPermissionsAsync(identity, status: ProjectStatus, project: Project): Promise<"ok" | "failed">` — no-op for internal projects; reads the status's snapshot (expand), diffs `statusDesired`, applies; never throws (returns "failed").

- [ ] **Step 1: failing tests** — fresh customer: setUp creates group `Contoso (customer)` owned by Owners, six folders, and the report is `set-up` with every check `matches`. Second setUp: zero staged operations (assert the fake's batch/call log grew by reads only). Drift: revoke the group's Read on the Tasks folder in the fake → check reports `drifted` naming the Tasks folder; setUp converges. Two customers: Tags desired includes both groups. Status items: a Draft in the folder becomes unique team-only; a Submitted with unique perms is reset. `syncStatusPermissionsAsync` on an internal project stages nothing; on a provider failure returns "failed".
- [ ] **Step 2–4:** FAIL → implement → PASS (`--project=app`).
- [ ] **Step 5: commit** `feat(tracker): provision and check customer access`.

### Task 8: Admin "Customer access" section

**Files:**

- Create: `samples/spfx-sample/src/webparts/adminDashboard/components/CustomerAccessSetup.tsx`
- Modify: `AdminDashboard.tsx` (render it after `ReportManagersSetup`; pass a data context — the web part already builds `ctx`; pass it and a `SitePagesContext` down), `AdminDashboardWebPart.ts` (construct `SitePagesContext`; expose `window.pd.customerAccess = { check(), setUpAll() }` for the live spec)
- Test: `samples/spfx-sample/tests/app/` admin component test if the app harness can mount Admin; otherwise the service tests of Task 7 plus a render test

**Interfaces:**

- Consumes: Task 7.
- UI: a table of customers (Title, state pill: Not set up / Set up / Drifted, the differing check names under Drifted), a per-row **Set up access** button, **Set up all**, and a status line. Gated: rendered only when `authorization.hasPermission("managePermissions")`; otherwise "You need permission to manage permissions on this site."

- [ ] **Step 1: failing test** — with fakes: rows render with states; clicking Set up access on a not-set-up row turns it Set up; drifted row lists "Tasks folder".
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5: commit** `feat(tracker): Admin customer access section`.

### Task 9: placement of every create + draft sync + Files tab

**Files:**

- Modify: `src/app/projects/ProjectsScreen.tsx` (create: `beforeSubmit` refuses a customer with no `GroupId` — "Set up this customer's access on Admin first."; `folder: folderFor`), `src/app/workspace/tasks/TasksTab.tsx`, `TaskList.tsx` if it creates, `MilestonesTab.tsx`, `FilesTab.tsx` (`folder: folderFor(project)`; displayed folder via `relativeToCustomer`), `src/app/status/startStatus.ts` (`add(..., { folder })`, then `syncStatusPermissionsAsync`), `src/app/status/StatusMonthCard.tsx` (after a save that changed `State`, `syncStatusPermissionsAsync`; on "failed", `toast.warning("Saved, but who can see it was not updated. Run Customer access on Admin to repair.")`). Wherever programs are created with a customer (Admin reference lists / seed): in the customer's folder.
- Modify: `src/webparts/adminDashboard/speel/seed.ts` — create customer programs and one customer project (with a task, milestone, Draft and Submitted status) only for customers that are set up, in their folders; skip others with a console note.
- Test: `samples/spfx-sample/tests/app/` — one test per create path asserting the fake insert's folder (`customer-<id>` for a customer project; root for internal); refusal message for an un-set-up customer; withdraw-to-draft and submit each call sync once; finalise/reopen call it zero times.

**Interfaces:**

- Consumes: Tasks 4, 6, 7. The app's `identity` is available where `useReportManager` gets it — reuse that route.

- [ ] **Step 1: failing tests** (as listed). **Step 2:** FAIL. **Step 3:** implement. **Step 4:** sample `unit`+`app`+`layout` green, `build:check` green.
- [ ] **Step 5: commit** `feat(tracker): customer records live in the customer's folder; drafts stay team-only`.

### Task 10: live proof spec (written, not run)

**Files:**

- Create: `samples/spfx-sample/tests/customerAccess.spec.ts`; add it to the `e2e` project's testMatch allowlist in `playwright.config.ts`
- Modify: `samples/spfx-sample/.env.example` (document optional `SP_PROBE_LOGIN`)

**Interfaces:**

- Consumes: `window.pd` on the admin page (Task 8), identity's `authorization.effectivePermissions(resource, user)` via a `window.pd.customerAccess.probe(...)` helper you add in Task 8's wiring if direct access is awkward.

Behaviour: on the admin page, pick the probe — `SP_PROBE_LOGIN` if set, else the first site user (PrincipalType user, has email, not the signed-in account) not in Owners, Members or Visitors; fail with a clear message if none. Create customer "Probe Customer zz", set up access, add the probe to its group (identity), create a project with a task, milestone, Draft status, Submitted status and a risk; then assert the probe's `viewListItems`: true on the project/task/milestone/submitted status items, its Customer row, the Tags list, the app page; false on the Draft, the risk, an internal project, another set-up customer's folder (create a second throwaway customer); `editListItems` false on all. Submit the Draft → `syncStatusPermissionsAsync` → viewable. Teardown in `finally`: remove the probe from the group, delete the test items, folders, customers and groups.

- [ ] **Step 1:** write the spec; `npx tsc --noEmit -p tests` (or the sample's test typecheck) passes; `npx playwright test --list --project=e2e` lists it.
- [ ] **Step 2: commit** `test(tracker): live customer-access proof by effective permissions`.

### Task 11: gates

- [ ] Root `npm run verify` (exit 0), `npm run format:check` (only `.auth/*.json` may warn), sample `npx playwright test --project=unit --project=layout --project=app`, `npm run build:check`. Record counts in the ledger.
