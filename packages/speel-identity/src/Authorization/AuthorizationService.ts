import { InvalidOperationException } from "@speel/core";
import type { GroupManager } from "../Principals/GroupManager.js";
import type { IIdentityProvider } from "../providers/IIdentityProvider.js";
import type { PermissionKind } from "../Permissions/PermissionKind.js";
import type { Policy, PolicyContext } from "./PolicyBuilder.js";
import type { PrincipalResolver } from "../Principals/PrincipalResolver.js";
import type { ResourceResolver } from "../Permissions/ResourceResolver.js";
import type { UserRef } from "../refs.js";
import {
  resourceKey,
  root,
  type ResourceRef,
} from "../Permissions/resources.js";

/**
 * Who and what a question is about, with `fallback` for a call that named no resource.
 *
 * Told by how many arguments arrived rather than by `undefined`: a caller whose row has not
 * loaded passes `undefined`, and answering that for the root could allow what the row would
 * not. It is passed on, and the resolver refuses it.
 */
function askedAbout(
  on: [] | [resource: ResourceRef, user?: UserRef],
  fallback: ResourceRef,
): readonly [resource: ResourceRef, user: UserRef | undefined] {
  return on.length === 0 ? [fallback, undefined] : [on[0], on[1]];
}

/**
 * The read-only asking — the only identity service most pages touch.
 *
 * Answers come from the whole set of effective permissions, fetched once per
 * resource-and-user and cached, so a page asking four questions about one source costs one
 * round trip. A save clears the cache, because it has just changed the answers.
 */
export class AuthorizationService {
  readonly #effective = new Map<string, Promise<ReadonlySet<PermissionKind>>>();

  constructor(
    private readonly provider: IIdentityProvider,
    private readonly resources: ResourceResolver,
    private readonly principals: PrincipalResolver,
    private readonly groups: GroupManager,
    private readonly policies: ReadonlyMap<string, Policy>,
  ) {}

  /** Omit the resource to ask about the root, and the user to ask about the current one. */
  async hasPermission(
    kind: PermissionKind,
    ...on: [] | [resource: ResourceRef, user?: UserRef]
  ): Promise<boolean> {
    return this.#allows(kind, ...askedAbout(on, root()));
  }

  /** The whole set, for surfaces that display capability rather than branch on one name. */
  async effectivePermissions(
    ...on: [] | [resource: ResourceRef, user?: UserRef]
  ): Promise<ReadonlySet<PermissionKind>> {
    return this.#permissionsOn(...askedAbout(on, root()));
  }

  async #allows(
    kind: PermissionKind,
    resource: ResourceRef,
    user: UserRef | undefined,
  ): Promise<boolean> {
    return (await this.#permissionsOn(resource, user)).has(kind);
  }

  async #permissionsOn(
    resource: ResourceRef,
    user: UserRef | undefined,
  ): Promise<ReadonlySet<PermissionKind>> {
    const resolved = this.resources.resolve(resource);
    const login =
      user === undefined ? undefined : await this.principals.userLogin(user);
    const key = `${resourceKey(resolved)}|${login ?? ""}`;

    let pending = this.#effective.get(key);
    if (pending === undefined) {
      pending = this.provider.getEffectivePermissionsAsync(resolved, login);
      // A rejected read is not an answer; evict it so the next ask retries.
      void pending.catch(() => {
        if (this.#effective.get(key) === pending) this.#effective.delete(key);
      });
      this.#effective.set(key, pending);
    }
    return pending;
  }

  /**
   * A named policy, asked about the given resource or else the policy's own. Every requirement
   * must hold, and the first failure short-circuits the rest — requirements cost round trips,
   * and a policy that has already failed cannot pass.
   *
   * An unregistered name throws rather than returning false: a typo that reads as "denied"
   * is a security bug wearing the costume of working code.
   */
  async authorize(
    name: string,
    ...on: [] | [resource: ResourceRef, user?: UserRef]
  ): Promise<boolean> {
    const policy = this.policies.get(name);
    if (policy === undefined) {
      const known = [...this.policies.keys()].join(", ") || "none registered";
      throw new InvalidOperationException(
        `No authorization policy named '${name}'. Known policies: ${known}.`,
      );
    }

    const [resource, user] = askedAbout(on, policy.scope);
    const ctx: PolicyContext = {
      user,
      resource: this.resources.resolve(resource),
      hasPermission: (kind) => this.#allows(kind, resource, user),
      isMember: (group) => this.groups.isMember(group, user),
    };

    for (const requirement of policy.requirements) {
      const met =
        requirement.kind === "permission"
          ? await this.#allows(requirement.permission, resource, user)
          : requirement.kind === "group"
            ? await this.groups.isMember(requirement.group, user)
            : await requirement.predicate(ctx);
      if (!met) return false;
    }
    // A policy with no requirements authorizes everyone; that is what it asked for.
    return true;
  }

  /** Drop cached permissions. Called for you by `saveChangesAsync`. */
  clearCache(): void {
    this.#effective.clear();
  }
}
