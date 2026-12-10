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
