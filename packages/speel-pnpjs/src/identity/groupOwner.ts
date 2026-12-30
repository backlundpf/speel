import "@pnp/sp/webs/index.js";
import "@pnp/sp/site-groups/web.js";
import { extractWebUrl, spPost, SPQueryable, type SPFI } from "@pnp/sp";
import { InjectHeaders } from "@pnp/queryable";
import { NoStore } from "./noStore.js";

/**
 * Makes a user or a group the owner of a site group, and rejects if SharePoint did not.
 *
 * REST's SetUserAsOwner takes a user only. Given a group's id it answers 200 and changes
 * nothing, so a group goes through the client object model instead, and the owner is read back
 * either way.
 */
export async function setGroupOwner(
  sp: SPFI,
  groupId: number,
  ownerId: number,
): Promise<void> {
  const { siteGroups } = sp.web;
  const group = siteGroups.getById(groupId);
  const groupsWithId = await siteGroups
    .filter(`Id eq ${ownerId}`)
    .select("Id")();
  if (groupsWithId.length > 0) await setOwnerToGroup(sp, groupId, ownerId);
  else await group.setUserAsOwner(ownerId);

  const owner: { Id: number } = await SPQueryable(group, "owner")
    .select("Id")
    .using(NoStore())();
  if (owner.Id !== ownerId) {
    throw new Error(
      `SharePoint accepted principal ${ownerId} as the owner of group ${groupId}, ` +
        `but principal ${owner.Id} still owns it.`,
    );
  }
}

/** `group.Owner = owner; group.Update()`, in the client object model's own protocol. */
async function setOwnerToGroup(
  sp: SPFI,
  groupId: number,
  ownerId: number,
): Promise<void> {
  const url = `${extractWebUrl(sp.web.toUrl())}_vti_bin/client.svc/ProcessQuery`;
  const groupById = (objectPath: number, id: number) =>
    `<Method Id="${objectPath}" ParentId="3" Name="GetById">` +
    `<Parameters><Parameter Type="Number">${id}</Parameter></Parameters></Method>`;
  const body =
    `<Request SchemaVersion="15.0.0.0" LibraryVersion="16.0.0.0" ApplicationName="speel" ` +
    `xmlns="http://schemas.microsoft.com/sharepoint/clientquery/2009">` +
    `<Actions>` +
    `<SetProperty Id="6" ObjectPathId="4" Name="Owner"><Parameter ObjectPathId="5" /></SetProperty>` +
    `<Method Name="Update" Id="7" ObjectPathId="4" />` +
    `</Actions><ObjectPaths>` +
    // ClientContext.Current.Web.SiteGroups
    `<StaticProperty Id="1" TypeId="{3747adcd-a3c3-41b9-bfab-4a64dd2f1e0a}" Name="Current" />` +
    `<Property Id="2" ParentId="1" Name="Web" />` +
    `<Property Id="3" ParentId="2" Name="SiteGroups" />` +
    groupById(4, groupId) +
    groupById(5, ownerId) +
    `</ObjectPaths></Request>`;

  // A failure arrives as a 200 too, in the first part of the answer.
  const [answer] = await spPost<
    { ErrorInfo: { ErrorMessage: string } | null }[]
  >(
    SPQueryable([sp.web, url]).using(
      InjectHeaders({ "Content-Type": "text/xml" }),
    ),
    { body },
  );
  if (answer?.ErrorInfo) throw new Error(answer.ErrorInfo.ErrorMessage);
}
