import { describe, expect, it } from "vitest";
import { forbiddenWrite } from "./guard.ts";

const API = "https://contoso.sharepoint.com/sites/x/_api";
const LIST = `${API}/web/lists/getByTitle('SpeelLive-1-perm')`;

const batch = (...lines: string[]) =>
  lines
    .map(
      (l) => `--b\r\nContent-Type: application/http\r\n\r\n${l} HTTP/1.1\r\n`,
    )
    .join("\r\n");

describe("forbiddenWrite", () => {
  it.each([
    "web/breakroleinheritance(copyRoleAssignments=true,clearSubscopes=false)",
    "web/resetroleinheritance",
    "web/roleassignments/addroleassignment(principalid=5,roledefid=1)",
    "web/RoleAssignments/removeroleassignment(principalid=5,roledefid=1)",
    "site/rootweb/breakroleinheritance",
    "web/roledefinitions",
    "web/roledefinitions(1073741829)",
    "web/roledefinitions/getById(1)",
  ])("refuses a write to %s", (path) => {
    expect(forbiddenWrite(`${API}/${path}`, "POST")).toMatch(/web/i);
  });

  it("refuses one hidden among allowed requests in a batch", () => {
    const body = batch(
      `POST ${LIST}/breakroleinheritance(copyRoleAssignments=true)`,
      `POST ${API}/web/roleassignments/addroleassignment(principalid=5,roledefid=1)`,
    );
    expect(forbiddenWrite(`${API}/$batch`, "POST", body)).toMatch(/web/i);
  });

  it("refuses a write to a list that is not the suite's own", () => {
    const other = `${API}/web/lists/getByTitle('Documents')/items(1)`;
    expect(forbiddenWrite(other, "POST")).toMatch(/Documents/);
    expect(forbiddenWrite(encodeURI(other), "DELETE")).toMatch(/Documents/);
  });

  it("allows every read, and the same changes on the suite's own lists", () => {
    expect(forbiddenWrite(`${API}/web/roledefinitions`, "GET")).toBeNull();
    expect(forbiddenWrite(`${API}/web/roleassignments`)).toBeNull();
    expect(
      forbiddenWrite(
        `${API}/$batch`,
        "POST",
        batch(
          `GET ${API}/web/roleassignments`,
          `GET ${API}/web/lists/getByTitle('Documents')/items`,
          `POST ${LIST}/items(1)/breakroleinheritance(copyRoleAssignments=false)`,
          `POST ${LIST}/roleassignments/addroleassignment(principalid=5,roledefid=1)`,
        ),
      ),
    ).toBeNull();
    expect(forbiddenWrite(`${API}/web/lists`, "POST")).toBeNull();
    expect(forbiddenWrite(`${API}/contextinfo`, "POST")).toBeNull();
  });
});
