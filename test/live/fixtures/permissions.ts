import type { Held } from "../browser/index.ts";
import type { Rest } from "./rest.ts";

/** What a web, list or item really holds, read over REST. `path` is relative to `_api/`. */
export async function heldAt(rest: Rest, path: string): Promise<Held> {
  const raw = await rest.get<{
    HasUniqueRoleAssignments: boolean;
    RoleAssignments: {
      PrincipalId: number;
      RoleDefinitionBindings: { Name: string }[];
    }[];
  }>(
    `${path}?$select=HasUniqueRoleAssignments,RoleAssignments/PrincipalId,RoleAssignments/RoleDefinitionBindings/Name` +
      "&$expand=RoleAssignments/RoleDefinitionBindings",
  );
  return {
    unique: raw.HasUniqueRoleAssignments,
    roles: Object.fromEntries(
      raw.RoleAssignments.map((a) => [
        a.PrincipalId,
        a.RoleDefinitionBindings.map((b) => b.Name).sort(),
      ]),
    ),
  };
}

export const listAt = (title: string): string =>
  `web/lists/getByTitle('${title}')`;

export const itemAt = (title: string, id: number): string =>
  `${listAt(title)}/items(${id})`;

/** The site's Owners group, whose Full Control every plan keeps, and the signed-in account. */
export async function whoIs(
  rest: Rest,
): Promise<{ owners: number; me: number }> {
  const owners = await rest.get<{ Id: number }>("web/associatedownergroup");
  const me = await rest.get<{ Id: number }>("web/currentuser");
  return { owners: owners.Id, me: me.Id };
}
