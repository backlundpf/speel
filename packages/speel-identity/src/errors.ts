import type { SiteGroup } from "@speel/core";
import type { IdentityOperation } from "./Save/IdentityChangeQueue.js";

export interface IdentityOperationFailure {
  readonly operation: IdentityOperation;
  readonly error: Error;
  /**
   * What is safe to retry. `failed` did not apply, and repeating it unchanged will most likely
   * fail again. `unknown` was lost with its request and may have applied. `notSent` never left,
   * because an earlier request was lost; retrying a `notSent` grant after an `unknown` break can
   * put it on the parent, so read the resource's state first.
   */
  readonly outcome: "failed" | "unknown" | "notSent";
}

/**
 * The platform's own refusal of an operation, as opposed to a reference that never resolved:
 * both are `failed`, but only a refusal can mean the caller lacks permission.
 */
export class OperationRefusedError extends Error {}

/** What a completed save reports when everything landed. */
export interface IdentitySaveResult {
  readonly applied: number;
}

/**
 * No transaction spans securables, so a save can be part-applied.
 *
 * Throwing with the tally rather than returning it means a caller cannot ignore the failures
 * by accident, while still being told exactly what landed — which matters, because the
 * queue is emptied either way and a blind retry would otherwise re-run what succeeded.
 * `applied` counts only what is known to have landed; each failure's `outcome` says whether
 * the rest might have.
 */
export class IdentitySaveException extends Error {
  constructor(
    readonly applied: number,
    readonly failures: readonly IdentityOperationFailure[],
  ) {
    const verb = failures.every((f) => f.outcome === "failed")
      ? "failed"
      : "did not complete";
    // Everything in a lost request has the same message, so each distinct one appears once.
    const reasons = new Set(failures.map((f) => f.error.message));
    super(
      `${failures.length} of ${applied + failures.length} identity operations ${verb}: ` +
        [...reasons].join("; "),
    );
    this.name = "IdentitySaveException";
  }
}

/**
 * A group was created but its owner could not be set. The group EXISTS — `group` is it — so
 * the create must not be retried (the platform would refuse the title as taken); finish with
 * `groups.setOwner(error.group, owner)`. `cause` is the owner step's own failure.
 */
export class GroupOwnerNotSetException extends Error {
  readonly cause: unknown;
  constructor(
    readonly group: SiteGroup,
    cause: unknown,
  ) {
    super(
      `Group '${group.Title ?? group.Id}' was created, but its owner could not be set: ` +
        (cause instanceof Error ? cause.message : String(cause)),
    );
    this.name = "GroupOwnerNotSetException";
    this.cause = cause;
  }
}
