import { test, expect } from "@playwright/test";
import type { Principal } from "@speel/core";
import type { RoleAssignment } from "@speel/identity";
import {
  PORTAL_PAGE,
  TEAM_PAGE,
  CUSTOMER_VISIBLE_LISTS,
  customerFolder,
  customerFolderDesired,
  customerGroupTitle,
  folderFor,
  relativeToCustomer,
  sharedDesired,
  statusDesired,
  webDesired,
} from "../../src/app/access/accessModel";

const p = (Id: number, Title: string): Principal =>
  ({ Id, Title, PrincipalType: 8 }) as Principal;
const team = p(5, "Members");
const owners = p(3, "Owners");
const group = p(40, "Contoso (customer)");
const other = p(41, "Fabrikam (customer)");
const visitors = p(4, "Visitors");
const ids = (a: RoleAssignment[]) =>
  a.map((x) => [x.member.Id, [...x.roles].sort()]);

test.describe("customer access layout", () => {
  test("names: folder, group, lists, page", () => {
    expect(customerFolder(7)).toBe("customer-7");
    expect(customerGroupTitle("Contoso")).toBe("Contoso (customer)");
    expect(CUSTOMER_VISIBLE_LISTS).toEqual([
      "Projects",
      "Programs",
      "Tasks",
      "Milestones",
      "ProjectStatuses",
      "ProjectArtifacts",
    ]);
    expect(TEAM_PAGE).toBe("ProjectDashboard.aspx");
    expect(PORTAL_PAGE).toBe("CustomerPortal.aspx");
  });

  test("folderFor: a customer's records go in its folder, internal ones at the root", () => {
    expect(folderFor({ CustomerId: 7 })).toBe("customer-7");
    expect(folderFor({ CustomerId: null })).toBeUndefined();
    expect(folderFor({})).toBeUndefined();
  });

  test("a customer folder: team and owners Full Control, the group Read", () => {
    const d = customerFolderDesired(team, owners, group);
    expect(d.inherits).toBe(false);
    expect(ids(d.assignments)).toEqual([
      [5, ["Full Control"]],
      [3, ["Full Control"]],
      [40, ["Read"]],
    ]);
  });

  test("a draft status is team-only; submitted and locked inherit", () => {
    const draft = statusDesired("Draft", team, owners);
    expect(draft.inherits).toBe(false);
    expect(ids(draft.assignments)).toEqual([
      [5, ["Full Control"]],
      [3, ["Full Control"]],
    ]);
    expect(statusDesired("Submitted", team, owners)).toEqual({
      inherits: true,
      assignments: [],
    });
    expect(statusDesired("Locked", team, owners)).toEqual({
      inherits: true,
      assignments: [],
    });
  });

  test("shared securables keep the web's grants, drop system roles, and add every customer group", () => {
    const web: RoleAssignment[] = [
      { member: owners, roles: ["Full Control"] },
      { member: team, roles: ["Full Control", "Limited Access"] },
      { member: visitors, roles: ["Read"] },
      { member: p(99, "Someone"), roles: ["Limited Access"] },
    ];
    const d = sharedDesired(web, [group, other], "Read");
    expect(d.inherits).toBe(false);
    expect(ids(d.assignments)).toEqual([
      [3, ["Full Control"]],
      [5, ["Full Control"]],
      [4, ["Read"]],
      [40, ["Read"]],
      [41, ["Read"]],
    ]);
    expect(
      ids(sharedDesired(web, [group], "Contribute").assignments).at(-1),
    ).toEqual([40, ["Contribute"]]);
  });

  test("the web keeps everything it grants, and the team gains Full Control", () => {
    const web: RoleAssignment[] = [
      { member: owners, roles: ["Full Control"] },
      { member: team, roles: ["Edit"] },
      { member: visitors, roles: ["Read", "Limited Access"] },
    ];
    expect(ids(webDesired(web, team).assignments)).toEqual([
      [3, ["Full Control"]],
      [5, ["Edit", "Full Control"]],
      [4, ["Read"]],
    ]);
    expect(
      ids(
        webDesired([{ member: owners, roles: ["Full Control"] }], team)
          .assignments,
      ),
    ).toEqual([
      [3, ["Full Control"]],
      [5, ["Full Control"]],
    ]);
  });

  test("relativeToCustomer hides the customer folder segment", () => {
    expect(
      relativeToCustomer(
        "/sites/x/ProjectArtifacts/customer-7/Specs",
        "ProjectArtifacts",
        7,
      ),
    ).toBe("Specs");
    expect(
      relativeToCustomer(
        "/sites/x/ProjectArtifacts/customer-7",
        "ProjectArtifacts",
        7,
      ),
    ).toBe("");
    expect(
      relativeToCustomer(
        "/sites/x/ProjectArtifacts/Specs",
        "ProjectArtifacts",
        null,
      ),
    ).toBe("Specs");
    expect(
      relativeToCustomer(
        "/sites/x/ProjectArtifacts/customer-70/a",
        "ProjectArtifacts",
        7,
      ),
    ).toBe("customer-70/a");
  });
});
