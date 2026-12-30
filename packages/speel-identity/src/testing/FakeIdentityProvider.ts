import type {
  ISecurable,
  RoleAssignment,
} from "../Permissions/permissionTypes.js";
import type {
  AssociatedGroupNames,
  AssociatedGroupRecords,
  IIdentityProvider,
  IdentityBatchOperation,
  IdentityBatchResult,
} from "../providers/IIdentityProvider.js";
import type {
  RoleDefinitionChanges,
  RoleDefinitionCloneSpec,
  RoleDefinitionSpec,
  RoleKind,
} from "../Roles/roleDefinitions.js";
import type { PermissionKind } from "../Permissions/PermissionKind.js";
import { toPrincipal } from "../Principals/mapPrincipal.js";
import {
  resourceKey,
  type ResolvedResource,
} from "../Permissions/resources.js";

type Rec = Record<string, unknown>;

/** A provider's group records say they are groups. */
const asGroup = (rec: Rec): Rec => ({ PrincipalType: 8, ...rec });

/** Copied on the way in and out, so applied operations change the fake's state alone. */
const copyAssignments = (from: readonly RoleAssignment[]): RoleAssignment[] =>
  from.map((a) => ({ member: { ...a.member }, roles: [...a.roles] }));

const lostResult = ({
  clientToken,
}: IdentityBatchOperation): IdentityBatchResult => ({
  kind: "unknown",
  clientToken,
  body: "The request was lost.",
});

/**
 * An in-memory `IIdentityProvider`. `calls` records the mutations, which is what lets a test
 * assert that staged work reached the wire — and, before a save, that it did not. `reads`
 * records effective-permission fetches separately, so asserting the cache does not disturb
 * assertions about mutation ordering.
 */
export class FakeIdentityProvider implements IIdentityProvider {
  readonly calls: string[] = [];
  readonly reads: string[] = [];
  /** Op count per chunk sent, so tests can assert chunking without disturbing `calls`. */
  readonly batches: number[] = [];
  /** Operations per chunk. Unlimited, so a save is one chunk unless a test says otherwise. */
  chunkSize = Infinity;
  /**
   * The 0-based chunk whose request is lost within the next `executeBatchAsync` call: its
   * operations come back `unknown`, later ones `notSent`, and none of them apply. Cleared by
   * that call.
   */
  loseChunk?: number;
  /** Called with each chunk's 0-based index as it is sent; aborting here still completes it. */
  onChunk?: (chunk: number) => void;
  /** Unset, as for a platform whose break adds nothing; set it to test the cleanup. */
  callerRoleOnBreak?: RoleKind;

  readonly #granted = new Map<string, Set<PermissionKind>>();
  readonly #assignments = new Map<string, RoleAssignment[]>();
  #currentUser: Rec = {
    Id: 1,
    Title: "Test User",
    LoginName: "test@x.com",
  };
  readonly #users = new Map<number, Rec>();
  readonly #groups = new Map<number, Rec>();
  readonly #membership = new Map<number, Set<number>>(); // groupId -> userIds

  setCurrentUser(rec: Rec): void {
    this.#currentUser = rec;
    if (typeof rec.Id === "number") this.#users.set(rec.Id, rec);
  }

  #associated: AssociatedGroupRecords | undefined;

  /** Every name must be given: `null` for a group the site is meant to lack. */
  seedAssociatedGroups(groups: {
    [K in keyof AssociatedGroupNames]: Rec | null;
  }): void {
    this.#associated = Object.fromEntries(
      Object.entries(groups as Record<string, Rec | null>).map(
        ([name, rec]) => [name, rec && asGroup(rec)],
      ),
    ) as AssociatedGroupRecords;
  }

  seedUser(rec: Rec): void {
    this.#users.set(rec.Id as number, rec);
  }
  seedGroup(rec: Rec): void {
    this.#groups.set(rec.Id as number, asGroup(rec));
  }

  seedMembership(groupId: number, userId: number): void {
    const set = this.#membership.get(groupId) ?? new Set<number>();
    set.add(userId);
    this.#membership.set(groupId, set);
  }

  getCurrentUserAsync(): Promise<Rec> {
    return Promise.resolve(this.#currentUser);
  }

  ensureUserAsync(loginName: string): Promise<Rec> {
    this.calls.push("ensureUserAsync");
    const existing = [...this.#users.values()].find(
      (u) => u.LoginName === loginName,
    );
    if (existing) return Promise.resolve(existing);
    const id = Math.max(0, ...this.#users.keys()) + 1;
    const created: Rec = {
      Id: id,
      Title: loginName,
      LoginName: loginName,
      PrincipalType: 1,
    };
    this.#users.set(id, created);
    return Promise.resolve(created);
  }

  getUserGroupsAsync(userId: number): Promise<Rec[]> {
    const out: Rec[] = [];
    for (const [groupId, members] of this.#membership) {
      const group = this.#groups.get(groupId);
      if (group !== undefined && members.has(userId)) out.push(group);
    }
    return Promise.resolve(out);
  }

  /** Rejects until `seedAssociatedGroups`: the fake cannot know the names to answer with. */
  getAssociatedGroupsAsync(): Promise<AssociatedGroupRecords> {
    return this.#associated
      ? Promise.resolve(this.#associated)
      : Promise.reject(
          new Error("Call seedAssociatedGroups before reading them."),
        );
  }

  createGroupAsync(title: string, description?: string): Promise<Rec> {
    this.calls.push(`createGroup:${title}`);
    const failure = this.#takeFailure("createGroup");
    if (failure) return Promise.reject(failure);
    const clash = [...this.#groups.values()].some((g) => g.Title === title);
    if (clash) {
      return Promise.reject(
        new Error(`A group named '${title}' already exists.`),
      );
    }
    const id = Math.max(0, ...[...this.#groups.keys()]) + 1;
    const rec: Rec = asGroup({ Id: id, Title: title });
    if (description !== undefined) rec.Description = description;
    this.#groups.set(id, rec);
    return Promise.resolve(rec);
  }

  readonly #failNext = new Map<string, Error>();

  /**
   * Make the next call of an immediate operation fail once with `error`. `op` is the `calls`
   * prefix: `"setGroupOwner"`, `"createGroup"`, `"getSecurable"`.
   */
  failNext(op: string, error: Error = new Error(`${op} failed`)): void {
    this.#failNext.set(op, error);
  }

  #takeFailure(op: string): Error | undefined {
    const e = this.#failNext.get(op);
    this.#failNext.delete(op);
    return e;
  }

  setGroupOwnerAsync(groupId: number, ownerPrincipalId: number): Promise<void> {
    this.calls.push(`setGroupOwner:${groupId}:${ownerPrincipalId}`);
    const failure = this.#takeFailure("setGroupOwner");
    if (failure) return Promise.reject(failure);
    const group = this.#groups.get(groupId);
    if (group === undefined) {
      return Promise.reject(new Error(`No group with id ${groupId}.`));
    }
    group.OwnerId = ownerPrincipalId;
    return Promise.resolve();
  }

  executeBatchAsync(
    ops: readonly IdentityBatchOperation[],
    options: { readonly signal?: AbortSignal } = {},
  ): Promise<readonly IdentityBatchResult[]> {
    const { loseChunk } = this;
    delete this.loseChunk;
    const results: IdentityBatchResult[] = [];
    let lost = false;
    for (let sent = 0; results.length < ops.length; sent += 1) {
      if (lost || options.signal?.aborted) {
        for (const { clientToken } of ops.slice(results.length)) {
          results.push({ kind: "notSent", clientToken });
        }
        break;
      }
      const chunk = ops.slice(results.length, results.length + this.chunkSize);
      this.batches.push(chunk.length);
      this.onChunk?.(sent);
      lost = sent === loseChunk;
      for (const op of chunk) {
        results.push(lost ? lostResult(op) : this.#apply(op));
      }
    }
    return Promise.resolve(results);
  }

  #apply(op: IdentityBatchOperation): IdentityBatchResult {
    const result = this.#applyBatchOp(op);
    if (result.kind === "success") this.#applyPermissionOp(op);
    return result;
  }

  /** One op at a time, pushing the SAME `calls` strings the per-op methods always did. */
  #applyBatchOp(op: IdentityBatchOperation): IdentityBatchResult {
    const { clientToken } = op;
    switch (op.kind) {
      case "addGroupMember": {
        this.calls.push(`addGroupMember:${op.groupId}:${op.loginName}`);
        const user = [...this.#users.values()].find(
          (u) => u.LoginName === op.loginName,
        );
        if (user === undefined) {
          return {
            kind: "failure",
            clientToken,
            status: 404,
            body: `No seeded user with login '${op.loginName}'.`,
          };
        }
        this.seedMembership(op.groupId, user.Id as number);
        return { kind: "success", clientToken };
      }
      case "removeGroupMember":
        this.calls.push(`removeGroupMember:${op.groupId}:${op.userId}`);
        this.#membership.get(op.groupId)?.delete(op.userId);
        return { kind: "success", clientToken };
      case "breakInheritance":
        this.calls.push(
          `breakInheritance:${resourceKey(op.resource)}:${op.copyExisting}:${op.resetDescendants}`,
        );
        return { kind: "success", clientToken };
      case "resetInheritance":
        this.calls.push(`resetInheritance:${resourceKey(op.resource)}`);
        return { kind: "success", clientToken };
      case "grant":
        this.calls.push(
          `addRole:${resourceKey(op.resource)}:${op.principalId}:${op.roleDefinitionId}`,
        );
        return { kind: "success", clientToken };
      case "revoke":
        this.calls.push(
          `removeRole:${resourceKey(op.resource)}:${op.principalId}:${op.roleDefinitionId}`,
        );
        return { kind: "success", clientToken };
    }
  }

  searchPrincipalsAsync(query: string, maxResults: number): Promise<Rec[]> {
    const q = query.toLowerCase();
    const hit = (v: unknown): boolean =>
      typeof v === "string" && v.toLowerCase().includes(q);
    return Promise.resolve(
      [...this.#users.values()]
        .filter((u) => hit(u.Title) || hit(u.LoginName))
        .slice(0, maxResults),
    );
  }

  // ---- permissions -------------------------------------------------------------------

  /** Omit `loginName` to grant the kinds to everyone who asks about this resource. */
  seedPermissions(
    resource: ResolvedResource,
    kinds: readonly PermissionKind[],
    loginName = "*",
  ): void {
    this.#granted.set(`${resourceKey(resource)}|${loginName}`, new Set(kinds));
  }

  seedRoleAssignments(
    resource: ResolvedResource,
    assignments: readonly RoleAssignment[],
  ): void {
    this.#assignments.set(resourceKey(resource), copyAssignments(assignments));
  }

  readonly #unique = new Map<string, boolean>();

  /**
   * State a resource's permission snapshot — what
   * `permissions.for(resource).securable()` and `assignments()` then read. Applied
   * break/grant/revoke/reset operations update it, so a second diff reads what the first
   * apply left. Unseeded resources inherit and hold nothing.
   */
  seedResourceSecurable(
    resource: ResolvedResource,
    state: { unique?: boolean; assignments: readonly RoleAssignment[] },
  ): void {
    this.#unique.set(resourceKey(resource), state.unique === true);
    this.seedRoleAssignments(resource, state.assignments);
  }

  /** Operations carry role ids and assignments hold names; an unseeded role is named by its id. */
  #roleName(id: number): string {
    return (this.#roleDefsById.get(id)?.Name as string | undefined) ?? `#${id}`;
  }

  #principalRec(id: number): Rec {
    const user = this.#users.get(id);
    if (user) return { PrincipalType: 1, ...user };
    const group = this.#groups.get(id);
    if (group) return { PrincipalType: 8, ...group };
    return { Id: id };
  }

  /** Applied permission ops change the modelled state (calls are recorded separately). */
  #applyPermissionOp(op: IdentityBatchOperation): void {
    if (
      op.kind !== "breakInheritance" &&
      op.kind !== "resetInheritance" &&
      op.kind !== "grant" &&
      op.kind !== "revoke"
    ) {
      return;
    }
    const key = resourceKey(op.resource);
    const held = this.#assignments.get(key) ?? [];
    switch (op.kind) {
      case "breakInheritance":
        this.#unique.set(key, true);
        if (!op.copyExisting) this.#assignments.set(key, []);
        return;
      case "resetInheritance":
        this.#unique.set(key, false);
        this.#assignments.set(key, []);
        return;
      case "grant": {
        const role = this.#roleName(op.roleDefinitionId);
        const existing = held.find((a) => a.member.Id === op.principalId);
        if (existing) {
          if (!existing.roles.includes(role)) existing.roles.push(role);
        } else {
          held.push({
            member: toPrincipal(this.#principalRec(op.principalId)),
            roles: [role],
          });
        }
        this.#assignments.set(key, held);
        return;
      }
      case "revoke": {
        const role = this.#roleName(op.roleDefinitionId);
        const next = held.flatMap((a) => {
          if (a.member.Id !== op.principalId) return [a];
          const roles = a.roles.filter((r) => r !== role);
          return roles.length > 0 ? [{ ...a, roles }] : [];
        });
        this.#assignments.set(key, next);
        return;
      }
    }
  }

  getSecurableAsync(resource: ResolvedResource): Promise<ISecurable> {
    const key = resourceKey(resource);
    this.reads.push(`securable:${key}`);
    const failure = this.#takeFailure("getSecurable");
    if (failure) return Promise.reject(failure);
    return Promise.resolve({
      HasUniqueRoleAssignments: this.#unique.get(key) ?? false,
      RoleAssignments: copyAssignments(this.#assignments.get(key) ?? []),
    });
  }

  readonly #roleDefsById = new Map<number, Rec>();
  readonly #roleKinds = new Map<number, Set<PermissionKind>>();

  /**
   * Seed a role definition resolvable via identity.roles / role-name refs. `kinds` is what
   * the level permits.
   */
  seedRoleDefinition(
    rd: Rec & { Id: number },
    kinds: readonly PermissionKind[] = [],
  ): void {
    this.#roleDefsById.set(rd.Id, { ...rd });
    this.#roleKinds.set(rd.Id, new Set(kinds));
  }

  /** Test hook: what a level permits, as names. */
  roleKinds(id: number): PermissionKind[] {
    return [...(this.#roleKinds.get(id) ?? [])];
  }

  #addRoleDefinition(
    name: string,
    kinds: Set<PermissionKind>,
    extras: { description?: string; order?: number },
  ): Rec {
    const id = Math.max(1073741900, ...this.#roleDefsById.keys()) + 1;
    const rec: Rec = { Id: id, Name: name };
    if (extras.description !== undefined) rec.Description = extras.description;
    if (extras.order !== undefined) rec.Order = extras.order;
    this.#roleDefsById.set(id, rec);
    this.#roleKinds.set(id, kinds);
    return { ...rec };
  }

  createRoleDefinitionAsync(spec: RoleDefinitionSpec): Promise<Rec> {
    this.calls.push(`createRole:${spec.name}`);
    if ([...this.#roleDefsById.values()].some((r) => r.Name === spec.name)) {
      return Promise.reject(
        new Error(`A role definition named '${spec.name}' already exists.`),
      );
    }
    return Promise.resolve(
      this.#addRoleDefinition(spec.name, new Set(spec.permissions), spec),
    );
  }

  cloneRoleDefinitionAsync(
    sourceId: number,
    spec: RoleDefinitionCloneSpec,
  ): Promise<Rec> {
    this.calls.push(`cloneRole:${sourceId}:${spec.name}`);
    if (!this.#roleDefsById.has(sourceId)) {
      return Promise.reject(
        new Error(`No role definition with id ${sourceId}.`),
      );
    }
    if ([...this.#roleDefsById.values()].some((r) => r.Name === spec.name)) {
      return Promise.reject(
        new Error(`A role definition named '${spec.name}' already exists.`),
      );
    }
    const kinds = new Set(this.#roleKinds.get(sourceId) ?? []);
    for (const k of spec.add ?? []) kinds.add(k);
    for (const k of spec.remove ?? []) kinds.delete(k);
    return Promise.resolve(this.#addRoleDefinition(spec.name, kinds, spec));
  }

  updateRoleDefinitionAsync(
    id: number,
    changes: RoleDefinitionChanges,
  ): Promise<Rec> {
    this.calls.push(`updateRole:${id}`);
    const rec = this.#roleDefsById.get(id);
    if (!rec) {
      return Promise.reject(new Error(`No role definition with id ${id}.`));
    }
    if (changes.name !== undefined) rec.Name = changes.name;
    if (changes.description !== undefined)
      rec.Description = changes.description;
    if (changes.order !== undefined) rec.Order = changes.order;
    if (changes.permissions !== undefined) {
      this.#roleKinds.set(id, new Set(changes.permissions));
    } else if (changes.add !== undefined || changes.remove !== undefined) {
      const kinds = new Set(this.#roleKinds.get(id) ?? []);
      for (const k of changes.add ?? []) kinds.add(k);
      for (const k of changes.remove ?? []) kinds.delete(k);
      this.#roleKinds.set(id, kinds);
    }
    return Promise.resolve({ ...rec });
  }

  deleteRoleDefinitionAsync(id: number): Promise<void> {
    this.calls.push(`deleteRole:${id}`);
    this.#roleDefsById.delete(id);
    this.#roleKinds.delete(id);
    return Promise.resolve();
  }

  getRoleDefinitionsAsync(): Promise<Rec[]> {
    return Promise.resolve(
      [...this.#roleDefsById.values()].map((r) => ({ ...r })),
    );
  }

  getEffectivePermissionsAsync(
    resource: ResolvedResource,
    loginName?: string,
  ): Promise<ReadonlySet<PermissionKind>> {
    const key = resourceKey(resource);
    this.reads.push(`${key}|${loginName ?? ""}`);
    const exact = this.#granted.get(`${key}|${loginName ?? "*"}`);
    return Promise.resolve(new Set(exact ?? this.#granted.get(`${key}|*`)));
  }
}
