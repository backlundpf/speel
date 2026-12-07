// src/groupMemberSource.ts
//
// The `siteGroupMembers` provider source: one row per (group, user), the join core's
// SiteGroupMember models. SharePoint has no such collection — membership is
// `sitegroups(n)/users` — so the rows are assembled here, one request per group, and
// the source answers by GroupId only.
import type { FilterNode, ISourceHandle } from "@speel/core";
import { QueryTranslationException } from "@speel/core";

export const GROUP_MEMBERS_KEY = "siteGroupMembers";

const GROUP_ID_ONLY =
  "siteGroupMembers is read by GroupId only (GroupId eq / in, or an or of GroupId eq).";

/** Membership row ids pack GroupId and UserId: GroupId * 2^26 + UserId. */
const MEMBER_ID_SHIFT = 2 ** 26;

export function isGroupMembersSource(source: ISourceHandle): boolean {
  return source.kind === "provider" && source.key === GROUP_MEMBERS_KEY;
}

/** Refusal for the reads this source cannot answer (by id, ordered). */
export function groupMembersUnsupported(what: string): Error {
  return new Error(`${GROUP_ID_ONLY} ${what}`);
}

/**
 * The group ids a filter names. Only `GroupId eq`, `GroupId in` and an `or` of those
 * are answerable — anything else would need every group's membership, which is the
 * one read SharePoint fails outright when any group is hidden.
 */
export function groupIdsOf(filter: FilterNode | undefined): number[] {
  if (!filter) {
    throw groupMembersUnsupported("A read without a filter is not supported.");
  }
  switch (filter.kind) {
    case "or":
      return filter.children.flatMap(groupIdsOf);
    case "compare":
      if (filter.column === "GroupId" && filter.op === "eq")
        return [Number(filter.value)];
      break;
    case "in":
      if (filter.column === "GroupId" && !filter.negate)
        return filter.values.map(Number);
      break;
  }
  throw new QueryTranslationException(GROUP_ID_ONLY, filter);
}

/** One membership row, `Id` packed from the two ids; throws rather than collide. */
export function memberRow(
  groupId: number,
  userId: number,
): { Id: number; GroupId: number; UserId: number } {
  for (const id of [groupId, userId]) {
    if (id >= MEMBER_ID_SHIFT) {
      throw new Error(
        `siteGroupMembers: principal id ${id} is too large to pack into a membership row id (limit ${MEMBER_ID_SHIFT}).`,
      );
    }
  }
  return {
    Id: groupId * MEMBER_ID_SHIFT + userId,
    GroupId: groupId,
    UserId: userId,
  };
}

/** A row in the caller's projection: `Id`, then only the fields asked for. */
export function projectMemberRow(
  row: { Id: number; GroupId: number; UserId: number },
  fields: readonly string[],
): Record<string, unknown> {
  const out: Record<string, unknown> = { Id: row.Id };
  for (const f of fields) {
    if (f in row) out[f] = row[f as keyof typeof row];
  }
  return out;
}

/**
 * A group's users read that yields no rows rather than failing: 403 is a group whose
 * membership the current user may not see (verified live — the entry fails alone,
 * the batch and the other entries succeed); 404 is an id that is no group.
 */
export function isUnreadableGroup(err: unknown): boolean {
  if (typeof err !== "object" || err === null || !("status" in err))
    return false;
  const status = (err as { status: unknown }).status;
  return status === 403 || status === 404;
}
