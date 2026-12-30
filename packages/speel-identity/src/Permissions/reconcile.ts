import { InvalidOperationException } from "@speel/core";
import {
  IdentitySaveException,
  OperationRefusedError,
  type IdentityOperationFailure,
} from "../errors.js";

import type { Principal, SiteUser } from "@speel/core";
import type { ISecurable, RoleAssignment } from "./permissionTypes.js";
import type { RoleDefinition } from "../Roles/roleDefinitions.js";
import type { ResourceRef } from "./resources.js";
import type { SpeelIdentity } from "../SpeelIdentity.js";
import type { IdentityOperation } from "../Save/IdentityChangeQueue.js";

/**
 * How to compare. Always passed, because forgetting the platform's own roles would be silent
 * and harmful: they would bury the real findings, and revoking one could cut off access
 * elsewhere. A platform with no such roles passes `[]`.
 */
export interface DiffOptions {
  /** Roles the platform assigns itself: never compared, never revoked. */
  readonly ignoreRoles: readonly string[];
}

/** What a policy wants one securable to grant. The engine's only input type of its own. */
export interface DesiredPermissions {
  /** The resource should inherit; `assignments` is then empty. */
  inherits: boolean;
  assignments: RoleAssignment[];
}

export interface SecurableDifference {
  kind: "inheritance" | "missing" | "extra" | "wrong-role";
  detail: string;
}

export interface SecurableReport {
  status: "matches" | "drift";
  unique: boolean;
  /** What the securable holds, ignored roles included. */
  assignments: RoleAssignment[];
  differences: SecurableDifference[];
}

/** One step of a plan: what `applySecurables` runs, and what a confirmation dialog renders. */
export type PlannedOperation =
  /**
   * "Break inheritance, leaving only what this plan grants": applying it also revokes the
   * role the platform leaves the caller with on a no-copy break, unless the plan grants the
   * caller that role (see `applySecurables`).
   */
  | { kind: "break" }
  | { kind: "reset" }
  | { kind: "grant" | "revoke"; principal: Principal; role: string };

type AssignmentOperation = Extract<PlannedOperation, { principal: Principal }>;

export type ApplyResult =
  | { ok: true; applied: number }
  | {
      ok: false;
      /** What is known to have landed. */
      applied: number;
      message: string;
      /** Each operation that did not, or may not have; `outcome` says which. */
      failures: readonly IdentityOperationFailure[];
    };

/** One securable and the operations that would converge it. */
export interface SecurablePlan {
  resource: ResourceRef;
  plan: readonly PlannedOperation[];
}

const nameOf = (p: Principal): string => p.Title ?? `#${p.Id}`;

/**
 * The securable's held state, or a loud refusal.
 *
 * `ISecurable`'s members are optional, so an entity read WITHOUT the securable expand would
 * otherwise diff as "inherits, holds nothing" — the worst silent default a diff engine could
 * have. A read that loaded the snapshot leaves a list, empty or not, and a flag, so `undefined`
 * reliably means that part was never loaded. `held` is a copy: a report hands it to the caller.
 */
function heldState(actual: ISecurable): {
  unique: boolean;
  held: RoleAssignment[];
} {
  const { RoleAssignments: assignments, HasUniqueRoleAssignments: unique } =
    actual;
  if (assignments === undefined || unique === undefined) {
    const missing =
      assignments === undefined
        ? "RoleAssignments"
        : "HasUniqueRoleAssignments";
    throw new InvalidOperationException(
      `This securable's snapshot is not fully loaded: ${missing} is missing. ` +
        "Read it with .expand((x) => x.RoleAssignments) or permissions.for(x).securable() first.",
    );
  }
  return {
    unique,
    held: assignments.map((a) => ({ ...a, roles: [...a.roles] })),
  };
}

/** The held roles that count for comparison. */
const comparable = (a: RoleAssignment, options: DiffOptions): string[] =>
  a.roles.filter((r) => !options.ignoreRoles.includes(r));

const sameSet = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((r) => b.includes(r));

/**
 * Compare one securable's held state with what the policy wants on it.
 *
 * Pure — the actual state arrives ON the securable (an entity carrying the snapshot, or the
 * `ISecurable` that `permissions.for(x).securable()` returns). `desired.inherits` is a claim
 * about inheritance alone; otherwise principals are compared by exact role SETS, leaving out
 * the `options.ignoreRoles` they hold.
 */
export function diffSecurable(
  actual: ISecurable,
  desired: DesiredPermissions,
  options: DiffOptions,
): SecurableReport {
  const { unique, held } = heldState(actual);
  const differences: SecurableDifference[] = [];

  if (desired.inherits) {
    if (unique) {
      differences.push({
        kind: "inheritance",
        detail:
          "Has unique permissions; the policy expects it to inherit from the site.",
      });
    }
    return {
      status: differences.length === 0 ? "matches" : "drift",
      unique,
      assignments: held,
      differences,
    };
  }

  if (!unique) {
    differences.push({
      kind: "inheritance",
      detail:
        "Inherits its permissions; the policy expects unique permissions.",
    });
  }

  const heldByPrincipal = new Map(held.map((a) => [a.member.Id, a]));
  const wantedIds = new Set(desired.assignments.map((a) => a.member.Id));

  for (const wanted of desired.assignments) {
    const has = heldByPrincipal.get(wanted.member.Id);
    const roles = has === undefined ? [] : comparable(has, options);
    if (roles.length === 0) {
      differences.push({
        kind: "missing",
        detail: `${nameOf(wanted.member)} should have ${wanted.roles.join(", ")}.`,
      });
    } else if (!sameSet(roles, wanted.roles)) {
      differences.push({
        kind: "wrong-role",
        detail: `${nameOf(wanted.member)} has ${roles.join(", ")}; the policy expects ${wanted.roles.join(", ")}.`,
      });
    }
  }

  for (const has of held) {
    if (wantedIds.has(has.member.Id)) continue;
    const roles = comparable(has, options);
    if (roles.length === 0) continue;
    differences.push({
      kind: "extra",
      detail: `${nameOf(has.member)} has ${roles.join(", ")}, which the policy does not grant.`,
    });
  }

  return {
    status: differences.length === 0 ? "matches" : "drift",
    unique,
    assignments: held,
    differences,
  };
}

/** Revokes and grants sort by principal id, then role name: ordinal, so every runtime agrees. */
function operationOrder(
  a: AssignmentOperation,
  b: AssignmentOperation,
): number {
  const aId = a.principal.Id ?? Number.MAX_SAFE_INTEGER;
  const bId = b.principal.Id ?? Number.MAX_SAFE_INTEGER;
  if (aId !== bId) return aId - bId;
  return a.role < b.role ? -1 : a.role > b.role ? 1 : 0;
}

/**
 * The exact operations an apply would stage, in order — what a confirmation dialog renders
 * is what runs. Pure, like the diff.
 *
 * An INHERITING securable plans a break plus the whole desired set: what its snapshot shows
 * is the parent's, and it dies with the break (`copyExisting: false`) — revoking any of it
 * would target assignments that no longer exist, and skipping a grant because inheritance
 * already provided the role would lose that access the moment the break lands. Removing any
 * role the break leaves the caller with is not planned here — the plan is pure and does not
 * know who the caller is — but the `break` op carries it: applying it removes that assignment.
 *
 * An already-UNIQUE securable reconciles by set difference: revokes before grants, and a
 * reset is never mixed with grants (the queue phase-orders resets last, which would discard
 * them).
 */
export function planOperations(
  actual: ISecurable,
  desired: DesiredPermissions,
  options: DiffOptions,
): PlannedOperation[] {
  const { unique, held } = heldState(actual);

  if (desired.inherits) {
    return unique ? [{ kind: "reset" }] : [];
  }

  if (!unique) {
    return [
      { kind: "break" },
      ...desired.assignments
        .flatMap((wanted) =>
          wanted.roles.map((role): AssignmentOperation => ({
            kind: "grant",
            principal: wanted.member,
            role,
          })),
        )
        .sort(operationOrder),
    ];
  }

  const revokes: AssignmentOperation[] = [];
  const grants: AssignmentOperation[] = [];
  const heldByPrincipal = new Map(held.map((a) => [a.member.Id, a]));
  const wantedIds = new Set(desired.assignments.map((a) => a.member.Id));

  for (const wanted of desired.assignments) {
    const has = heldByPrincipal.get(wanted.member.Id);
    const roles = has === undefined ? [] : comparable(has, options);
    for (const role of roles.filter((r) => !wanted.roles.includes(r))) {
      revokes.push({ kind: "revoke", principal: wanted.member, role });
    }
    for (const role of wanted.roles.filter((r) => !roles.includes(r))) {
      grants.push({ kind: "grant", principal: wanted.member, role });
    }
  }

  for (const has of held) {
    if (wantedIds.has(has.member.Id)) continue;
    for (const role of comparable(has, options)) {
      revokes.push({ kind: "revoke", principal: has.member, role });
    }
  }

  // Fixed order independent of the provider's read order, so comparing a freshly re-planned
  // plan with one the user approved is stable.
  return [...revokes.sort(operationOrder), ...grants.sort(operationOrder)];
}

/** Who a no-copy break leaves holding a role, and that role. */
interface AutomaticAssignment {
  caller: SiteUser;
  role: RoleDefinition;
}

/**
 * Resolved once per apply, and only when the provider names such a role and some plan breaks
 * — BEFORE anything is sent, so a site that cannot answer refuses the whole apply instead of
 * half-applying it.
 */
async function automaticAssignment(
  identity: SpeelIdentity,
  batch: readonly SecurablePlan[],
): Promise<AutomaticAssignment | undefined> {
  const kind = identity.permissions.callerRoleOnBreak;
  if (
    kind === undefined ||
    !batch.some((e) => e.plan.some((op) => op.kind === "break"))
  ) {
    return undefined;
  }
  const [caller, role] = await Promise.all([
    identity.users.me(),
    // By kind rather than by name, because the name can be localised.
    identity.roles.getByKind(kind),
  ]);
  if (caller.Id === undefined) {
    throw new InvalidOperationException(
      "The current user has no Id, so the role a break leaves them holding cannot be revoked.",
    );
  }
  if (role === null) {
    throw new InvalidOperationException(
      `This site has no role definition of kind '${kind}', so the role a break leaves the caller holding cannot be revoked.`,
    );
  }
  return { caller, role };
}

/** Each entry's failures from one save, attributed back by operation identity. */
async function saveAttributed(
  identity: SpeelIdentity,
  staged: readonly (readonly IdentityOperation[])[],
): Promise<IdentityOperationFailure[][]> {
  try {
    await identity.saveChangesAsync();
    return staged.map(() => []);
  } catch (err) {
    if (!(err instanceof IdentitySaveException)) throw err;
    const byOperation = new Map(err.failures.map((f) => [f.operation, f]));
    return staged.map((ops) => ops.flatMap((op) => byOperation.get(op) ?? []));
  }
}

/**
 * What to tell the person who ran the apply. Only a refusal quotes the platform's own error: an
 * uncertain result or an unresolved reference says nothing about what they may do. Nor does it
 * name a cause for the uncertain ones, since a provider that returned no result is one too.
 */
function describeFailures(
  applied: number,
  total: number,
  failures: readonly IdentityOperationFailure[],
): string {
  const count = (outcome: IdentityOperationFailure["outcome"]): number =>
    failures.filter((f) => f.outcome === outcome).length;
  const failed = count("failed");
  const unknown = count("unknown");
  const notSent = count("notSent");

  let message = `${applied} of ${total} operations applied`;
  if (failed > 0) message += `, ${failed} failed`;
  message += ".";
  const refusal = failures.find(
    (f) => f.error instanceof OperationRefusedError,
  );
  if (refusal !== undefined && refusal.error.message.length > 0) {
    const detail = refusal.error.message;
    message += ` ${/[.!?]$/.test(detail) ? detail : `${detail}.`}`;
  }
  const uncertain: string[] = [];
  if (unknown > 0) {
    uncertain.push(`${unknown} may or may not have been applied`);
  }
  if (notSent > 0) {
    uncertain.push(`${notSent} ${notSent === 1 ? "was" : "were"} not sent`);
  }
  if (uncertain.length > 0) {
    message += ` The save did not complete: ${uncertain.join(", and ")}.`;
  }
  return message;
}

/**
 * Stage every securable's plan on the one queue and save once — plus, when any plan breaks
 * inheritance and the provider names a `callerRoleOnBreak`, one more save for what the
 * platform did on its own.
 *
 * The queue already batches across resources, keeps each resource's operations grouped and
 * phase-ordered, and attributes failures per operation — which is what makes one save honest
 * per securable: the result array aligns with the input, and a securable reports `ok: false`
 * with its partial count and `failures` when any of its operations failed, may not have
 * applied, or was never sent. A refused operation leaves its batchmates unaffected; a lost
 * request stops everything after it. The save is still not atomic ACROSS securables;
 * there is no such transaction.
 *
 * A no-copy break may not be the empty slate the plan assumes: a platform can give the CALLER
 * an explicit assignment, so nobody is locked out mid-way. Unless the plan grants the caller
 * that role, it is revoked — in a second save, because the queue orders revokes
 * before grants, and a caller whose only rights on the securable were that assignment could
 * grant nothing after losing it. A securable whose own operations did not all land keeps the
 * caller's assignment: the result already reports the failure, and leaving the caller able
 * to manage it is what lets a re-run (which then sees a unique securable and revokes the
 * caller as an extra) converge it.
 */
export async function applySecurables(
  identity: SpeelIdentity,
  batch: readonly SecurablePlan[],
): Promise<ApplyResult[]> {
  const automatic = await automaticAssignment(identity, batch);

  // Stage per entry, snapshotting which queue operations each entry appended so a failure
  // can be attributed back by operation identity.
  const staged: IdentityOperation[][] = [];
  for (const entry of batch) {
    const before = identity.pendingChanges.length;
    if (entry.plan.length > 0) {
      const perms = identity.permissions.for(entry.resource);
      for (const op of entry.plan) {
        if (op.kind === "break") {
          // copyExisting: false — the plan grants everything the policy wants, so copying
          // the parent would manufacture extras this same apply then revokes, and briefly
          // grant access the policy does not name.
          perms.breakInheritance({ copyExisting: false });
        } else if (op.kind === "reset") {
          perms.resetInheritance();
        } else if (op.kind === "revoke") {
          perms.revoke(op.principal, op.role);
        } else {
          perms.grant(op.principal, op.role);
        }
      }
    }
    staged.push([...identity.pendingChanges.slice(before)]);
  }

  if (staged.every((ops) => ops.length === 0)) {
    return batch.map(() => ({ ok: true, applied: 0 }));
  }

  const failures = await saveAttributed(identity, staged);

  if (automatic !== undefined) {
    const { caller, role } = automatic;
    const cleanup: IdentityOperation[][] = batch.map((entry, i) => {
      const breaks = entry.plan.some((op) => op.kind === "break");
      const wantsIt = entry.plan.some(
        (op) =>
          op.kind === "grant" &&
          op.principal.Id === caller.Id &&
          op.role === role.Name,
      );
      if (!breaks || wantsIt || failures[i]!.length > 0) return [];
      const before = identity.pendingChanges.length;
      identity.permissions.for(entry.resource).revoke(caller, role);
      return [...identity.pendingChanges.slice(before)];
    });
    if (cleanup.some((ops) => ops.length > 0)) {
      const cleaned = await saveAttributed(identity, cleanup);
      cleaned.forEach((more, i) => {
        failures[i]!.push(...more);
        staged[i]!.push(...cleanup[i]!);
      });
    }
  }

  return staged.map((ops, i) => {
    const entryFailures = failures[i]!;
    const applied = ops.length - entryFailures.length;
    if (entryFailures.length === 0) return { ok: true, applied };
    return {
      ok: false,
      applied,
      message: describeFailures(applied, ops.length, entryFailures),
      failures: entryFailures,
    };
  });
}

/** One-securable convenience over `applySecurables`. */
export async function applySecurable(
  identity: SpeelIdentity,
  resource: ResourceRef,
  plan: readonly PlannedOperation[],
): Promise<ApplyResult> {
  const [result] = await applySecurables(identity, [{ resource, plan }]);
  return result as ApplyResult;
}
