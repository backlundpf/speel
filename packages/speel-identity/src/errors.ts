import type { SiteGroup } from "@speel/core";
import type { IdentityOperation } from "./Save/IdentityChangeQueue.js";

export interface IdentityOperationFailure {
  readonly operation: IdentityOperation;
  readonly error: Error;
}

/** What a completed save reports when everything landed. */
export interface IdentitySaveResult {
  readonly applied: number;
}

/**
 * SharePoint has no transaction spanning securables, so a save can be part-applied.
 *
 * Throwing with the tally rather than returning it means a caller cannot ignore the failures
 * by accident, while still being told exactly what landed — which matters, because the
 * queue is emptied either way and a blind retry would otherwise re-run what succeeded.
 */
export class IdentitySaveException extends Error {
  constructor(
    readonly applied: number,
    readonly failures: readonly IdentityOperationFailure[],
  ) {
    super(
      `${failures.length} of ${applied + failures.length} identity operations failed: ` +
        failures.map((f) => f.error.message).join("; "),
    );
    this.name = "IdentitySaveException";
  }
}

/**
 * A group was created but its owner could not be set. The group EXISTS — `group` is it — so
 * the create must not be retried (SharePoint refuses the title as taken); finish with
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
