import type { IIdentityProvider } from "./IIdentityProvider.js";
import type { IdentityDbContext } from "./IdentityDbContext.js";
import {
  InvalidOperationException,
  type SiteGroup,
  type SiteUser,
} from "@speel/core";
import type { GroupRef, UserRef } from "./refs.js";
import type { PrincipalResolver } from "./PrincipalResolver.js";
import type { IdentityChangeQueue } from "./IdentityChangeQueue.js";
import { toSiteGroup } from "./mapPrincipal.js";

/** A group and everyone in it, as `allWithMembers` returns them. */
export interface GroupMembership {
  group: SiteGroup;
  members: SiteUser[];
}

/**
 * The web's own three groups. Each is nullable because a web can genuinely lack one — whether
 * that matters is the caller's policy, not this package's.
 */
export interface AssociatedGroups {
  owners: SiteGroup | null;
  members: SiteGroup | null;
  visitors: SiteGroup | null;
}

/**
 * Group membership, in both directions.
 *
 * The group list and membership both read through the context — membership as the
 * `siteGroupMembers` join, `include((g) => g.Members).thenInclude((m) => m.User)` — so a
 * group whose membership the current user may not see loads with no members instead of
 * failing the read. The user → groups direction still goes through the seam.
 */
export class GroupManager {
  constructor(
    private readonly db: IdentityDbContext,
    private readonly provider: IIdentityProvider,
    private readonly resolver: PrincipalResolver,
    private readonly queue: IdentityChangeQueue,
  ) {}

  all(): Promise<SiteGroup[]> {
    return this.db.siteGroups.toArrayAsync();
  }

  /** A group by its title — the name SharePoint shows and the one a reference carries. */
  getByName(title: string): Promise<SiteGroup | null> {
    return this.db.siteGroups
      .where((b) => b.Title.eq(title))
      .firstOrDefaultAsync();
  }

  /**
   * Every group with its membership, read as one include: the groups, then each group's
   * members in one batch. `all()` plus `members()` per group answers the same question in
   * N+1; this is the shape a permissions screen actually wants.
   *
   * A group whose membership the current user may not see comes back with `members: []`
   * and `group.CanCurrentUserViewMembership === false` — check the flag before saying
   * "no members". It never fails the others.
   */
  async allWithMembers(): Promise<GroupMembership[]> {
    const groups = await this.db.siteGroups
      .asNoTracking()
      .include((g) => g.Members)
      .thenInclude((m) => m.User)
      .toArrayAsync();
    return groups.map((group) => ({ group, members: usersOf(group) }));
  }

  /**
   * The web's Owners, Members, and Visitors groups, in one round trip.
   *
   * Not three accessors: the caller that wants one almost always wants the set — "owners get
   * Full Control, members Contribute, visitors Read" is a single thought — and three accessors
   * would make that three requests.
   */
  async associated(): Promise<AssociatedGroups> {
    const rec = await this.provider.getAssociatedGroupsAsync();
    const map = (
      r: Record<string, unknown> | null | undefined,
    ): SiteGroup | null =>
      r === null || r === undefined ? null : toSiteGroup(r);
    return {
      owners: map(rec.owners),
      members: map(rec.members),
      visitors: map(rec.visitors),
    };
  }

  /**
   * Create a group and get it back.
   *
   * Deliberately immediate while every other mutation here stages: `saveChangesAsync` returns
   * a tally, not entities, and the whole point of creating a group is to reference the thing
   * you just made. `users.ensure()` is the same shape — a provisioning write that returns its
   * result.
   *
   * Not "ensure": a duplicate title is an error, not an idempotent no-op. SharePoint refuses
   * it, and a caller that wants friendlier handling should `get()` first.
   */
  async create(
    title: string,
    opts?: { description?: string },
  ): Promise<SiteGroup> {
    return toSiteGroup(
      await this.provider.createGroupAsync(title, opts?.description),
    );
  }

  async get(ref: GroupRef): Promise<SiteGroup | null> {
    return this.db.siteGroups.findAsync(await this.resolver.groupId(ref));
  }

  /**
   * The group's members. Throws when the current user may not see them: a bare
   * `SiteUser[]` has nowhere to carry the visibility flag, and `[]` would claim the group
   * is empty.
   */
  async members(group: GroupRef): Promise<SiteUser[]> {
    const groupId = await this.resolver.groupId(group);
    const found = await this.db.siteGroups
      .asNoTracking()
      .where((b) => b.Id.eq(groupId))
      .include((g) => g.Members)
      .thenInclude((m) => m.User)
      .firstOrDefaultAsync();
    if (!found) {
      throw new InvalidOperationException(`No site group with id ${groupId}.`);
    }
    if (found.CanCurrentUserViewMembership === false) {
      throw new InvalidOperationException(
        `Membership of '${found.Title}' is not visible to the current user.`,
      );
    }
    return usersOf(found);
  }

  /** Defaults to the current user, which is the question that actually gets asked. */
  async groupsFor(user?: UserRef): Promise<SiteGroup[]> {
    const userId = await this.resolver.userId(user);
    return (await this.provider.getUserGroupsAsync(userId)).map(toSiteGroup);
  }

  /**
   * Asked via the user's groups rather than the group's members: a person belongs to a handful
   * of groups, while a group can hold thousands of people.
   */
  async isMember(group: GroupRef, user?: UserRef): Promise<boolean> {
    const [groupId, groups] = await Promise.all([
      this.resolver.groupId(group),
      this.groupsFor(user),
    ]);
    return groups.some((g) => g.Id === groupId);
  }

  /**
   * Staged, not applied — `identity.saveChangesAsync()` puts it on the wire. Synchronous on
   * purpose, and the references are kept raw so they resolve against the state at save time.
   */
  addMember(group: GroupRef, user?: UserRef): void {
    this.queue.add({ op: "addGroupMember", group, user });
  }

  /** Staged; see `addMember`. */
  removeMember(group: GroupRef, user?: UserRef): void {
    this.queue.add({ op: "removeGroupMember", group, user });
  }
}

/** A loaded group's member users, in membership-row order. */
function usersOf(group: SiteGroup): SiteUser[] {
  return (group.Members ?? [])
    .map((m) => m.User)
    .filter((u): u is SiteUser => u !== undefined && u !== null);
}
