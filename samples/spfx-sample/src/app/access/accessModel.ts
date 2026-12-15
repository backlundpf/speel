// What customer access SHOULD look like, as pure data: names, folders and the desired
// permission state of each securable. Type-only speel imports, so unit tests load it
// without the entity model; `customerAccess.ts` reads the actual state and applies these.
import type { Principal } from "@speel/core";
import type { DesiredPermissions, RoleAssignment } from "@speel/identity";
import type { StatusState } from "../../entities/statusValues";
import { relativeFolder } from "../workspace/folders";

/** The lists whose customer records live in that customer's folder, readable by its group. */
export const CUSTOMER_VISIBLE_LISTS: readonly string[] = [
  "Projects",
  "Programs",
  "Tasks",
  "Milestones",
  "ProjectStatuses",
  "ProjectArtifacts",
];

/** The team's page in Site Pages: the tracker. Customers must not read it. */
export const TEAM_PAGE = "ProjectDashboard.aspx";

/** The customer portal's page in Site Pages: a customer reads it to load the portal. */
export const PORTAL_PAGE = "CustomerPortal.aspx";

const FULL_CONTROL = "Full Control";
const READ = "Read";

/**
 * Roles SharePoint grants on its own (identity's `SYSTEM_ROLES`, restated so this module
 * stays type-only): never desired, never carried over from the web.
 */
const SYSTEM_ROLES: readonly string[] = [
  "Limited Access",
  "System.LimitedView",
  "System.LimitedEdit",
];

/** A customer's folder name in every customer-visible list: stable under renames. */
export const customerFolder = (customerId: number): string =>
  `customer-${customerId}`;

/** The customer's site group title. */
export const customerGroupTitle = (customerTitle: string): string =>
  `${customerTitle} (customer)`;

/** Where a record of this project (or program, or customer) is created: its customer's
 *  folder, or the list root (`undefined`) for an internal one. */
export function folderFor(p: {
  CustomerId?: number | null;
}): string | undefined {
  const id = p.CustomerId;
  return typeof id === "number" && id > 0 ? customerFolder(id) : undefined;
}

const unique = (assignments: RoleAssignment[]): DesiredPermissions => ({
  inherits: false,
  assignments,
});

/** A customer folder: the team and the site owners manage it, the customer's group reads. */
export const customerFolderDesired = (
  team: Principal,
  owners: Principal,
  group: Principal,
): DesiredPermissions =>
  unique([
    { member: team, roles: [FULL_CONTROL] },
    { member: owners, roles: [FULL_CONTROL] },
    { member: group, roles: [READ] },
  ]);

/** A customer project's monthly status: a draft is the team's alone; once submitted (or
 *  locked) it inherits its folder's permissions, the customer's Read among them. */
export const statusDesired = (
  state: StatusState,
  team: Principal,
  owners: Principal,
): DesiredPermissions =>
  state === "Draft"
    ? unique([
        { member: team, roles: [FULL_CONTROL] },
        { member: owners, roles: [FULL_CONTROL] },
      ])
    : { inherits: true, assignments: [] };

/** The web's assignments without the roles SharePoint adds itself; empty ones dropped. */
function webGrants(web: readonly RoleAssignment[]): RoleAssignment[] {
  return web.flatMap((a) => {
    const roles = a.roles.filter((r) => !SYSTEM_ROLES.includes(r));
    return roles.length > 0 ? [{ member: a.member, roles }] : [];
  });
}

/** Add `roles` to `member`'s entry (merging by id), or append one. */
function withRoles(
  list: RoleAssignment[],
  member: Principal,
  roles: readonly string[],
): RoleAssignment[] {
  const at = list.findIndex((a) => a.member.Id === member.Id);
  if (at === -1) return [...list, { member, roles: [...roles] }];
  const merged = [...new Set([...list[at]!.roles, ...roles])];
  return list.map((a, i) =>
    i === at ? { member: a.member, roles: merged } : a,
  );
}

/**
 * A securable every customer needs (Tags, the shared views, the user settings, the portal
 * page): what the web grants, plus `role` for each provisioned customer group.
 */
export function sharedDesired(
  web: readonly RoleAssignment[],
  customerGroups: readonly Principal[],
  role: "Read" | "Contribute",
): DesiredPermissions {
  return unique(
    customerGroups.reduce(
      (acc, g) => withRoles(acc, g, [role]),
      webGrants(web),
    ),
  );
}

/** The web itself: everything it grants stays, and the team holds Full Control. Grant-only
 *  by construction — nothing the web holds is left out, so nothing is revoked. */
export const webDesired = (
  web: readonly RoleAssignment[],
  team: Principal,
): DesiredPermissions =>
  unique(withRoles(webGrants(web), team, [FULL_CONTROL]));

/** A create form's placement for a project's record: its customer's folder, if it has one. */
export function placement(project: { CustomerId?: number | null }): {
  folder?: string;
} {
  const folder = folderFor(project);
  return folder === undefined ? {} : { folder };
}

/** A file's folder as people read it, with the customer's own folder segment hidden. */
export function relativeToCustomer(
  fileDirRef: string | null | undefined,
  listRoot: string,
  customerId: number | null | undefined,
): string {
  const rel = relativeFolder(fileDirRef, listRoot);
  if (typeof customerId !== "number") return rel;
  const own = customerFolder(customerId);
  if (rel === own) return "";
  return rel.startsWith(`${own}/`) ? rel.slice(own.length + 1) : rel;
}
