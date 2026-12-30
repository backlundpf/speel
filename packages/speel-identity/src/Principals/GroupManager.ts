import type {
  AssociatedGroupNames,
  IIdentityProvider,
} from "../providers/IIdentityProvider.js";
import type { IdentityDbContext } from "../IdentityDbContext.js";
import {
  InvalidOperationException,
  SiteGroup,
  type SiteUser,
} from "@speel/core";
import type { GroupRef, PrincipalRef, UserRef } from "../refs.js";
import { GroupOwnerNotSetException } from "../errors.js";
import type { PrincipalResolver } from "./PrincipalResolver.js";
import type { IdentityChangeQueue } from "../Save/IdentityChangeQueue.js";
import { toSiteGroup } from "./mapPrincipal.js";

/** A group and everyone in it, as `allWithMembers` returns them. */
export interface GroupMembership {
  group: SiteGroup;
  members: SiteUser[];
}

/**
 * The groups the site comes with, under the provider's names. Each is nullable because a site
 * can genuinely lack one — whether that matters is the caller's policy, not this package's.
 */
export type AssociatedGroups = {
  [K in keyof AssociatedGroupNames]: SiteGroup | null;
};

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
   * members, batched. `all()` plus `members()` per group answers the same question in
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
   * The groups the site comes with, in one round trip.
   *
   * Not one accessor each: the caller that wants one almost always wants the set, and separate
   * accessors would make that several requests.
   */
  async associated(): Promise<AssociatedGroups> {
    const found = Object.entries(
      (await this.provider.getAssociatedGroupsAsync()) as Record<
        string,
        Record<string, unknown> | null | undefined
      >,
    );
    const groups = await this.fromSiteGroups(
      found.flatMap(([, rec]) => (rec ? [rec] : [])),
    );
    let next = 0;
    return Object.fromEntries(
      found.map(([name, rec]) => [name, rec ? groups[next++]! : null]),
    ) as AssociatedGroups;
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
   *
   * `owner` (a user or a group) is resolved before the group is created, so a bad ref fails
   * with nothing created; omitted, the creator owns it. If setting the owner then fails, the
   * group still exists, so this rejects with a
   * {@link GroupOwnerNotSetException} carrying the group — finish with `setOwner`, never by
   * creating again.
   */
  async create(
    title: string,
    opts?: { description?: string; owner?: PrincipalRef },
  ): Promise<SiteGroup> {
    // Resolve the owner first: a bad ref then fails with nothing created.
    const ownerId =
      opts?.owner === undefined
        ? undefined
        : await this.resolver.principalId(opts.owner);
    const rec = await this.provider.createGroupAsync(title, opts?.description);
    // The group exists from here on: a failed follow-up must not report the create as
    // failed (a retry would hit "name taken").
    let ownerError: { error: unknown } | undefined;
    if (ownerId !== undefined) {
      try {
        await this.provider.setGroupOwnerAsync(rec.Id as number, ownerId);
      } catch (error: unknown) {
        ownerError = { error };
      }
    }
    let group: SiteGroup;
    try {
      group = (await this.fromSiteGroups([rec]))[0]!;
    } catch {
      group = toSiteGroup(rec);
    }
    if (ownerError)
      throw new GroupOwnerNotSetException(group, ownerError.error);
    return group;
  }

  /**
   * Make `owner` — a user or a group — the owner of `group`. Immediate, like `create`: it is
   * the provisioning step `create({ owner })` runs, and the way to finish one that failed.
   */
  async setOwner(group: GroupRef, owner: PrincipalRef): Promise<void> {
    const [groupId, ownerId] = await Promise.all([
      this.resolver.groupId(group),
      this.resolver.principalId(owner),
    ]);
    await this.provider.setGroupOwnerAsync(groupId, ownerId);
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
    return this.fromSiteGroups(await this.provider.getUserGroupsAsync(userId));
  }

  /**
   * Asked via the user's groups rather than the group's members: a person belongs to a handful
   * of groups, while a group can hold thousands of people.
   */
  async isMember(group: GroupRef, user?: UserRef): Promise<boolean> {
    // The ids are all it needs, so it skips groupsFor's siteGroups read: one request.
    const [groupId, groups] = await Promise.all([
      this.resolver.groupId(group),
      this.resolver
        .userId(user)
        .then((id) => this.provider.getUserGroupsAsync(id)),
    ]);
    return groups.some((g) => g.Id === groupId);
  }

  /**
   * Identity's provider hands back the endpoint's own group records; the same groups read
   * from the `siteGroups` source carry `OwnerId` and `CanCurrentUserViewMembership` too.
   * One by-id read, which the storage provider sizes into requests; the answer keeps the
   * provider's order, and a group that read does not return (deleted in between) keeps the
   * provider's record rather than vanishing.
   */
  private async fromSiteGroups(
    records: readonly Record<string, unknown>[],
  ): Promise<SiteGroup[]> {
    const ids = [...new Set(records.map((r) => r.Id as number))];
    if (ids.length === 0) return [];
    const et = this.db.model.findEntityType(SiteGroup)!;
    const read = await this.db.provider.getItemsByIdsAsync(
      et.sourceHandle,
      ids,
      et.columnNames,
      { properties: et.properties },
    );
    const byId = new Map(ids.map((id, i) => [id, read[i]]));
    return records.map((r) => toSiteGroup(byId.get(r.Id as number) ?? r));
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
