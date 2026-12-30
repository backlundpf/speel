import { InvalidOperationException } from "@speel/core";
import { loadedSecurable } from "./securableExpand.js";

import type { IIdentityProvider } from "../providers/IIdentityProvider.js";
import type { ISecurable, RoleAssignment } from "./permissionTypes.js";
import type { IdentityChangeQueue } from "../Save/IdentityChangeQueue.js";
import type { PrincipalRef, RoleRef } from "../refs.js";
import type { RoleKind } from "../Roles/roleDefinitions.js";
import type { ResourceResolver } from "./ResourceResolver.js";
import type { ResourceRef } from "./resources.js";

export interface BreakInheritanceOptions {
  /** Keep the assignments inherited from the parent as a starting point. Default true. */
  copyExisting?: boolean;
  /**
   * Also make everything below this inherit from it again, discarding the unique assignments
   * there. When false, whatever already has unique assignments keeps them. Default false.
   */
  resetDescendants?: boolean;
}

/**
 * Permission changes for one resource. Every mutation stages; only the reads — `assignments()`
 * and `securable()` — go to the wire, because reading who holds what is not a change.
 *
 * Chainable, since the useful shape is one intention over one resource: break inheritance,
 * then grant the people who should keep access.
 */
export class ResourcePermissions {
  constructor(
    private readonly resource: ResourceRef,
    private readonly provider: IIdentityProvider,
    private readonly resolver: ResourceResolver,
    private readonly queue: IdentityChangeQueue,
  ) {}

  /**
   * Stop inheriting from the parent, which is what makes any grant here apply *here* — a grant
   * on a still-inheriting resource edits the parent's assignments instead.
   */
  breakInheritance(opts: BreakInheritanceOptions = {}): this {
    this.queue.add({
      op: "breakInheritance",
      resource: this.resource,
      copyExisting: opts.copyExisting ?? true,
      resetDescendants: opts.resetDescendants ?? false,
    });
    return this;
  }

  /** Go back to inheriting, discarding the unique assignments. */
  resetInheritance(): this {
    this.queue.add({ op: "resetInheritance", resource: this.resource });
    return this;
  }

  grant(principal: PrincipalRef, role: RoleRef): this {
    this.queue.add({ op: "grant", resource: this.resource, principal, role });
    return this;
  }

  revoke(principal: PrincipalRef, role: RoleRef): this {
    this.queue.add({ op: "revoke", resource: this.resource, principal, role });
    return this;
  }

  /**
   * Who holds which roles here. Immediate — a read, not a change.
   *
   * Deliberately not `async`: `resolve` throws synchronously for a resource that cannot be
   * named, and an `async` wrapper would turn that programming error into a rejection the
   * caller only discovers on await.
   */
  assignments(): Promise<RoleAssignment[]> {
    return this.securable().then(({ RoleAssignments }) => {
      if (RoleAssignments === undefined) {
        throw new InvalidOperationException(
          "The provider did not return the role assignments for this resource.",
        );
      }
      return RoleAssignments;
    });
  }

  /**
   * The whole permission state here — unique or inheriting, and every assignment — in the
   * shape an entity's securable expand loads, so `diffSecurable`, `planOperations` and
   * `applySecurables` take it for any resource: the root, a source, a row. Immediate.
   * Not `async`, for the reason `assignments()` gives.
   */
  securable(): Promise<ISecurable> {
    return this.provider
      .getSecurableAsync(this.resolver.resolve(this.resource))
      .then(loadedSecurable);
  }
}

/** Permission changes, addressed by resource. */
export class PermissionManager {
  constructor(
    private readonly provider: IIdentityProvider,
    private readonly resolver: ResourceResolver,
    private readonly queue: IdentityChangeQueue,
  ) {}

  /** @internal What `applySecurables` revokes after a break; the provider states it. */
  get callerRoleOnBreak(): RoleKind | undefined {
    return this.provider.callerRoleOnBreak;
  }

  /**
   * Accepts a descriptor, an entity type for its source, or an entity for its row. The source
   * and id are resolved from the model at save time, or when a read asks for them.
   */
  for(resource: ResourceRef): ResourcePermissions {
    return new ResourcePermissions(
      resource,
      this.provider,
      this.resolver,
      this.queue,
    );
  }
}
