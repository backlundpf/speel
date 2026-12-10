import type { SpeelIdentity } from "@speel/identity";

/** The SharePoint group whose members may finalise and reopen a month. */
export const REPORT_MANAGERS = "Report Managers";

export type ManagerState = "member" | "not-member" | "no-group";

/** Whether the current user is a report manager — or there is no such group to be in. The
 *  group is looked up first: asking membership of a group by a name that does not exist
 *  throws. */
export async function reportManagerState(
  identity: SpeelIdentity,
): Promise<ManagerState> {
  const group = await identity.groups.getByName(REPORT_MANAGERS);
  if (!group) return "no-group";
  return (await identity.groups.isMember(group)) ? "member" : "not-member";
}

/**
 * Makes sure the Report Managers group exists and the current user is in it: creates it if
 * missing, then adds the user if they are not a member. Says what it did.
 */
export async function ensureReportManagersAsync(
  identity: SpeelIdentity,
): Promise<{ created: boolean; added: boolean }> {
  let group = await identity.groups.getByName(REPORT_MANAGERS);
  const created = !group;
  if (!group)
    group = await identity.groups.create(REPORT_MANAGERS, {
      description: "Can finalise and reopen the monthly report.",
    });
  const added = !(await identity.groups.isMember(group));
  if (added) {
    identity.groups.addMember(group);
    await identity.saveChangesAsync();
  }
  return { created, added };
}
