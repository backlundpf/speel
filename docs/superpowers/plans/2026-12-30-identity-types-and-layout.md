# Identity types and layout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give each duplicated type in `@speel/identity` one declaration and group `src/` into folders.

**Architecture:** Files move first, in a commit with no other change, so the type edits review as small diffs. `src/index.ts` keeps explicit exports; folders get no barrels.

**Tech Stack:** TypeScript (NodeNext, `exactOptionalPropertyTypes`), vitest, changesets.

**Spec:** `docs/superpowers/specs/2026-12-30-identity-types-and-layout-design.md`

## Global Constraints

- Work on branch `refactor/identity-types-and-layout`. Paths below are relative to `packages/speel-identity` unless they start with `docs/` or `.changeset/`.
- Relative imports carry `.js`. `@speel/core` is the only dependency.
- No consumer app, organization, or tenant is named in any file or commit message.
- No runtime behavior changes, with one exception: `assignments()` also reads bindings wrapped in `{ results: [...] }`. `IdentityOperation` and every `kind`/`op` value stay as they are.
- `test/` stays flat; only its import paths change.
- Stage files by name, never `git add -A`.

## Review Focus

1. A role-assignment read wrapped as `{ results: [...] }`: `assignments()` returns the same rows as for a bare array (Task 2).
2. A UI that handles `break` and `reset`, then reads `op.principal`: still compiles, with or without `?.` (Task 3).
3. An entity typed through the built package: `RoleAssignments` still appears on `SpeelEntity` (Task 2).
4. An export lost while paths change: the public names before and after differ only by `RoleUpdate` (Tasks 1 and 4).
5. An untyped caller passing both `permissions` and `add`: `roles.update` still throws (existing test in `RoleManager.writes.test.ts`; keep it).

---

### Task 1: Move files into folders

**Files:**

- Move, with `git mv`, to the layout in the spec: `Principals/`, `Roles/`, `Permissions/`, `Authorization/`, `Save/`, `Settings/`, `providers/`. `roleDefinitions.ts` does not exist yet.
- Modify: import paths in `src/**` and `test/**`; paths in `src/index.ts`.

**Interfaces:**

- Produces: the module paths later tasks use, such as `src/Permissions/reconcile.ts`, `src/Roles/RoleManager.ts`, `src/providers/IIdentityProvider.ts`.

- [ ] **Step 1: Record the public names.** Run `npm run build`, then save the sorted names exported by `src/index.ts` (types included) to `$TMPDIR/identity-exports-before.txt`, using the TypeScript checker's `getExportsOfModule` on `dist/index.d.ts`.
- [ ] **Step 2: Move the files and rewrite the relative imports.** Change nothing else. Merge the duplicate export lines in `index.ts` that name one module (`refs`, `IdentityChangeQueue`), and group its exports by folder.
- [ ] **Step 3: Verify.** Run `npm run build && npm test`. Expected: 28 files and 207 tests pass, tsc clean. Repeat the listing from Step 1; expected: identical.
- [ ] **Step 4: Check the diff is only moves.** `git diff --cached -M --stat` shows renames, with changes only on import and export lines.
- [ ] **Step 5: Commit** `refactor(identity): group source files by feature`.

### Task 2: One home for role and securable types

**Files:**

- Create: `src/Roles/roleDefinitions.ts`
- Modify: `src/Permissions/{permissionTypes,PermissionManager,securableExpand,reconcile}.ts`, `src/Roles/{RoleManager,RoleDefinitionSet}.ts`, `src/providers/IIdentityProvider.ts`, `src/augmentation.ts`, `src/refs.ts`, `src/testing/*.ts`, `src/index.ts`
- Test: `test/PermissionManager.test.ts`, `test/RoleManager.writes.test.ts`; rename `test/roleUpdate.test-d.ts` to `test/roleDefinitionChanges.test-d.ts`

**Interfaces:**

- Produces, from `Roles/roleDefinitions.ts`: `RoleDefinition`, `RoleDefinitionSpec`, `RoleDefinitionCloneSpec` (all unchanged), `toRoleDefinition(rec: Record<string, unknown>): RoleDefinition`, and:

  ```ts
  export type RoleDefinitionChanges = {
    name?: string;
    description?: string;
    order?: number;
  } & (
    | { permissions?: readonly PermissionKind[]; add?: never; remove?: never }
    | {
        permissions?: never;
        add?: readonly PermissionKind[];
        remove?: readonly PermissionKind[];
      }
  );
  ```

- Produces, from `Permissions/permissionTypes.ts`: `RoleAssignment { member: Principal; roles: string[] }`.

- [ ] **Step 1: Point the type test at the new name.** In `roleDefinitionChanges.test-d.ts`, replace `RoleUpdate` with `RoleDefinitionChanges` from `../src/index.js`. Run `npm run test:types`. Expected: FAIL, unused `@ts-expect-error`, because today's type allows both forms.
- [ ] **Step 2: Create `roleDefinitions.ts`.** Move the types there, delete `RoleUpdate` and both old `toRoleDefinition` copies, and update importers. `RoleManager.update` takes `RoleDefinitionChanges`; `create` takes `opts: Omit<RoleDefinitionSpec, "name">`; `clone` takes `opts: Omit<RoleDefinitionCloneSpec, "name"> = {}`. Keep the runtime check in `update`. Carry the doc comments over, joining the two on `RoleUpdate` and `RoleDefinitionChanges`.
- [ ] **Step 3: Run `npm test`.** Expected: PASS, including "both forms" throwing at runtime.
- [ ] **Step 4: Write the failing wrapped-read test** in `PermissionManager.test.ts`, stubbing the harness provider's `getRoleAssignmentsAsync`:

  ```ts
  it("reads assignments whose bindings arrive wrapped in { results }", async () => {
    // provider returns [{ Member: { Id: 7, Title: "Ada" },
    //   RoleDefinitionBindings: { results: [{ Id: 1, Name: "Read" }] } }]
    expect(found.map((a) => [a.member.Id, a.roles])).toEqual([[7, ["Read"]]]);
  });
  ```

  Expected: FAIL with `[[7, []]]`.

- [ ] **Step 5: Reuse the mapping.** `assignments()` returns `asRoleAssignments(materializeSPRoleAssignments(records))`. It stays non-`async`, per its comment. Move `RoleAssignment` to `permissionTypes.ts` and fix that file's header comment. Run `npm test`. Expected: PASS.
- [ ] **Step 6: Extend `ISecurable` in the augmentation:** `interface SpeelEntity extends ISecurable {}`. Keep the file's comment.
- [ ] **Step 7: Verify the built package.** Run `npm run build && npm test`. Then type-check a throwaway file in `$TMPDIR` that imports `SpeelEntity` from `@speel/core` and `@speel/identity` from `dist`, and reads `e.RoleAssignments?.[0]?.Member.Id` and `e.HasUniqueRoleAssignments`. Expected: clean.
- [ ] **Step 8: Commit** `refactor(identity): declare role and securable types once`.

### Task 3: `PlannedOperation` as a discriminated union

**Files:**

- Modify: `src/Permissions/reconcile.ts`
- Create: `test/plannedOperation.test-d.ts`

**Interfaces:**

- Produces: `PlannedOperation` exactly as in the spec. Not exported: `type AssignmentOperation = Extract<PlannedOperation, { principal: Principal }>`, for `operationOrder` and the revoke and grant arrays.

- [ ] **Step 1: Write the type test.**

  ```ts
  import type { Principal } from "@speel/core";
  import type { PlannedOperation } from "../src/index.js";

  declare const ada: Principal;

  const grant: PlannedOperation = {
    kind: "grant",
    principal: ada,
    role: "Read",
  };
  // @ts-expect-error — a grant names a principal and a role.
  const bare: PlannedOperation = { kind: "grant" };
  // @ts-expect-error — a break names neither.
  const broken: PlannedOperation = {
    kind: "break",
    principal: ada,
    role: "Read",
  };

  // What a confirmation dialog does: handle the two bare kinds, then read the fields.
  function describe(op: PlannedOperation): string {
    if (op.kind === "break") return "break";
    if (op.kind === "reset") return "reset";
    const title: string | undefined = op.principal?.Title;
    const role: string = op.role;
    return `${title ?? ""} ${role}`;
  }

  export { grant, bare, broken, describe };
  ```

- [ ] **Step 2: Run `npm run test:types`.** Expected: FAIL (unused `@ts-expect-error`; `role` may be undefined).
- [ ] **Step 3: Change the type** and remove what it makes unnecessary: the `as Principal` and `as string` casts in `applySecurables`, `op.principal?.Id` in the caller check, and `a.role ?? ""` in `operationOrder`. Keep the `Id ?? Number.MAX_SAFE_INTEGER` fallback, since `Principal.Id` is optional. Move the comment on `break` to its union member.
- [ ] **Step 4: Run `npm test`.** Expected: PASS, with `reconcile.test.ts` unedited since Task 1.
- [ ] **Step 5: Commit** `refactor(identity): make PlannedOperation a discriminated union`.

### Task 4: Changeset, docs check, full verification

**Files:**

- Create: `.changeset/identity-types.md`
- Modify only if stale: `docs/identity.md`, `docs/permissions.md`, `README.md`

- [ ] **Step 1: Add the changeset**, `"@speel/identity": minor`. Say that `RoleUpdate` is now `RoleDefinitionChanges`, which rejects `permissions` together with `add`/`remove`, and that `principal` and `role` are required on planned grants and revokes.
- [ ] **Step 2: Check the docs.** Search the three files for `RoleUpdate`, moved source paths, and optional `principal`/`role`, and check the canonical examples against `src/index.ts`. Expected: no edits, because no documented capability changed. Record that in the PR body.
- [ ] **Step 3: Compare exports** with the Task 1 list. Expected: `RoleUpdate` is the only difference.
- [ ] **Step 4: Run `npm run verify` and `npm run format:check`** from the repo root. Expected: both pass. This covers `@speel/pnpjs` and `@speel/react` against the rebuilt package.
- [ ] **Step 5: Commit** `chore(identity): add changeset`.
