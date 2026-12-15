import { test, expect, type Page } from "@playwright/test";
import { openApp } from "./harness";

// Customer access over the fixture (window.__access): Contoso is customer 1 (group 60 stored),
// Fabrikam is customer 2 (not set up). The site's Owners are group 3, Members (the team) 5.
const CONTOSO = 1;
const FABRIKAM = 2;
const LISTS = [
  "Projects",
  "Programs",
  "Tasks",
  "Milestones",
  "ProjectStatuses",
  "ProjectArtifacts",
];

interface Check {
  name: string;
  report: { status: string; differences: { detail: string }[] };
}
interface Report {
  state: string;
  checks: Check[];
  problems: string[];
  customer: { GroupId: number | null };
}
type Op = "check" | "setUp";

const run = (page: Page, op: Op, id: number): Promise<Report> =>
  page.evaluate(
    async ([op, id]) => {
      const access = (
        window as unknown as {
          __access: Record<string, (id: number) => Promise<Report>>;
        }
      ).__access;
      const r = await access[op]!(id);
      // Plain data across the boundary.
      return JSON.parse(JSON.stringify(r)) as Report;
    },
    [op, id] as const,
  );
const calls = (page: Page): Promise<string[]> =>
  page.evaluate(() => [
    ...(window as unknown as { __identityProvider: { calls: string[] } })
      .__identityProvider.calls,
  ]);
const drifted = (r: Report): string[] =>
  r.checks.filter((c) => c.report.status !== "matches").map((c) => c.name);
/** Who holds which roles on a securable, as `<principal id>:<role>` pairs. */
const held = (page: Page, resource: Record<string, unknown>) =>
  page.evaluate(async (resource) => {
    const ids = (
      window as unknown as {
        __identityProvider: {
          getSecurableAsync(r: unknown): Promise<{
            HasUniqueRoleAssignments: boolean;
            RoleAssignments: {
              Member: { Id: number };
              RoleDefinitionBindings: { Name: string }[];
            }[];
          }>;
        };
      }
    ).__identityProvider;
    const s = await ids.getSecurableAsync(resource);
    return {
      unique: s.HasUniqueRoleAssignments,
      grants: s.RoleAssignments.flatMap((a) =>
        a.RoleDefinitionBindings.map((b) => `${a.Member.Id}:${b.Name}`),
      ).sort(),
    };
  }, resource);
const folderId = (page: Page, list: string, folder: string) =>
  page.evaluate(
    ([list, folder]) =>
      (
        window as unknown as {
          __ctx: Record<
            string,
            { getFolderIdAsync(p: string): Promise<number | null> }
          >;
        }
      ).__ctx[list]!.getFolderIdAsync(folder),
    [list, folder] as const,
  );

/** The fixture's two pages in Site Pages: the team's and (unless removed) the portal's. */
const pages = (page: Page): Promise<{ team: number; portal: number }> =>
  page.evaluate(
    () =>
      (window as unknown as { __pages: { team: number; portal: number } })
        .__pages,
  );

test.describe("Customer access", () => {
  test("a customer not set up reads as such, and checking it reads nothing", async ({
    page,
  }) => {
    await openApp(page, "");
    const r = await run(page, "check", FABRIKAM);
    expect(r.state).toBe("not-set-up");
    expect(r.checks).toEqual([]);
  });

  test("setting up a fresh customer creates its group, owned by Owners, its six folders, and every grant", async ({
    page,
  }) => {
    await openApp(page, "");
    const r = await run(page, "setUp", FABRIKAM);
    expect(r.problems).toEqual([]);
    expect(drifted(r)).toEqual([]);
    expect(r.state).toBe("set-up");
    const names = r.checks.map((c) => c.name);
    for (const l of LISTS) expect(names).toContain(`${l} folder`);
    for (const n of [
      "Customer record",
      "Tags list",
      "Shared views list",
      "User settings list",
      "Portal page",
      "Team page",
      "Site (team access)",
    ])
      expect(names).toContain(n);

    const made = await calls(page);
    expect(made).toContain("createGroup:Fabrikam (customer)");
    const groupId = r.customer.GroupId!;
    expect(made).toContain(`setGroupOwner:${groupId}:3`);

    // The folder: team and owners Full Control, the group Read — exactly that.
    const tasks = await folderId(page, "tasks", "customer-2");
    expect(
      await held(page, { kind: "item", list: "Tasks", id: tasks }),
    ).toEqual({
      unique: true,
      grants: ["3:Full Control", `${groupId}:Read`, "5:Full Control"].sort(),
    });
    // The team now holds Full Control on the site; nothing was taken from anyone.
    expect((await held(page, { kind: "web" })).grants).toEqual(
      ["3:Full Control", "4:Read", "5:Edit", "5:Full Control"].sort(),
    );
    // The page and the shared lists: the web's grants plus the customer group.
    expect((await held(page, { kind: "list", list: "Tags" })).grants).toContain(
      `${groupId}:Read`,
    );
    expect(
      (await held(page, { kind: "list", list: "Speel User Settings" })).grants,
    ).toContain(`${groupId}:Contribute`);
  });

  test("a group whose owner did not take is still used, and its owner set again", async ({
    page,
  }) => {
    await openApp(page, "");
    await page.evaluate(() =>
      (
        window as unknown as {
          __identityProvider: { failNext(op: string): void };
        }
      ).__identityProvider.failNext("setGroupOwner"),
    );
    const r = await run(page, "setUp", FABRIKAM);
    expect(r.state).toBe("set-up");
    expect(r.problems).toEqual([]);
    const made = await calls(page);
    expect(made.filter((c) => c.startsWith("createGroup:"))).toEqual([
      "createGroup:Fabrikam (customer)",
    ]);
    expect(
      made.filter((c) => c === `setGroupOwner:${r.customer.GroupId}:3`),
    ).toHaveLength(2);
  });

  test("an owner that cannot be set is reported, and access is set up anyway", async ({
    page,
  }) => {
    await openApp(page, "");
    await page.evaluate(() => {
      const ids = (
        window as unknown as {
          __identityProvider: { setGroupOwnerAsync: () => Promise<void> };
        }
      ).__identityProvider;
      ids.setGroupOwnerAsync = () => Promise.reject(new Error("Owner refused"));
    });
    const r = await run(page, "setUp", FABRIKAM);
    expect(r.state).toBe("set-up");
    expect(r.customer.GroupId).toBeGreaterThan(0);
    expect(r.problems).toEqual([
      "Fabrikam (customer): its owner could not be set to Tracker Owners (Owner refused).",
    ]);
  });

  test("a same-titled group that is not this customer's is never adopted, and set up all goes on", async ({
    page,
  }) => {
    await openApp(page, "");
    // Someone else's group already carries Fabrikam's group title.
    await page.evaluate(() =>
      (
        window as unknown as {
          __identityProvider: {
            seedGroup(r: unknown): void;
            linkGroup(id: number, t: string, o?: number, d?: string): void;
          };
        }
      ).__identityProvider.linkGroup(70, "Fabrikam (customer)"),
    );
    const reports = await page.evaluate(async () => {
      const access = (
        window as unknown as { __access: { setUpAll(): Promise<Report[]> } }
      ).__access;
      return JSON.parse(JSON.stringify(await access.setUpAll())) as Report[];
    });
    const [contoso, fabrikam] = reports;
    expect(contoso!.state).toBe("set-up");
    expect(fabrikam!.state).toBe("not-set-up");
    expect(fabrikam!.customer.GroupId).toBeNull();
    expect(fabrikam!.problems.join("\n")).toContain(
      "A site group named 'Fabrikam (customer)' already exists",
    );
    // Group 70 was granted nothing, anywhere.
    expect((await calls(page)).filter((c) => /:70:/.test(c))).toEqual([]);
  });

  test("a group an earlier half-run made for this customer is adopted", async ({
    page,
  }) => {
    await openApp(page, "");
    await page.evaluate(() =>
      (
        window as unknown as {
          __identityProvider: {
            linkGroup(id: number, t: string, o?: number, d?: string): void;
          };
        }
      ).__identityProvider.linkGroup(
        71,
        "Fabrikam (customer)",
        3,
        "Read access to Fabrikam's projects in the project tracker (customer #2).",
      ),
    );
    const r = await run(page, "setUp", FABRIKAM);
    expect(r.state).toBe("set-up");
    expect(r.customer.GroupId).toBe(71);
    expect(
      (await calls(page)).filter((c) => c.startsWith("createGroup:")),
    ).toEqual([]);
  });

  test("setting up stores the customer's group on its own, and saves nothing else pending on the context", async ({
    page,
  }) => {
    await openApp(page, "");
    const r = await page.evaluate(async (id) => {
      interface Entry {
        entity: unknown;
        state: string;
      }
      interface Set {
        toArrayAsync(): Promise<{ Id: number; Title: string }[]>;
        findAsync(id: number): Promise<Record<string, unknown> | null>;
      }
      interface Ctx {
        programs: Set;
        customers: Set;
        createScope(): Ctx;
        changeTracker: { detectChanges(): void; entries(): Entry[] };
      }
      const w = window as unknown as {
        __ctx: Ctx;
        __access: {
          setUp(id: number): Promise<{ customer: { GroupId: number } }>;
        };
      };
      const ctx = w.__ctx;
      // Something else is pending on the shared context.
      const program = (await ctx.programs.toArrayAsync())[0]!;
      const was = program.Title;
      program.Title = "Renamed, not saved";
      const report = await w.__access.setUp(id);
      const fresh = ctx.createScope();
      ctx.changeTracker.detectChanges();
      return {
        group: report.customer.GroupId,
        storedGroup: (await fresh.customers.findAsync(id))!.GroupId,
        storedTitle: (await fresh.programs.findAsync(program.Id))!.Title,
        was,
        pending: ctx.changeTracker
          .entries()
          .filter((e) => ["Added", "Modified", "Deleted"].includes(e.state))
          .map((e) =>
            e.entity === program ? "the program" : "something else",
          ),
      };
    }, FABRIKAM);
    expect(r.group).toBeGreaterThan(0);
    expect(r.storedGroup).toBe(r.group);
    expect(r.storedTitle).toBe(r.was);
    expect(r.pending).toEqual(["the program"]);
  });

  test("customers read the portal page, and the team page inherits", async ({
    page,
  }) => {
    await openApp(page, "");
    const r = await run(page, "setUp", FABRIKAM);
    expect(r.problems).toEqual([]);
    const groupId = r.customer.GroupId!;
    const { team, portal } = await pages(page);
    const onPortal = await held(page, {
      kind: "item",
      list: "Site Pages",
      id: portal,
    });
    expect(onPortal.unique).toBe(true);
    // The web's grants, the team's Full Control, and every set-up customer group's Read.
    expect(onPortal.grants).toEqual(
      [
        "3:Full Control",
        "4:Read",
        "5:Edit",
        "5:Full Control",
        "60:Read",
        `${groupId}:Read`,
      ].sort(),
    );
    const onTeam = await held(page, {
      kind: "item",
      list: "Site Pages",
      id: team,
    });
    expect(onTeam.unique).toBe(false);
    expect(onTeam.grants).not.toContain(`${groupId}:Read`);
  });

  test("a team page with its own permissions, a customer group among them, is drift and is reset", async ({
    page,
  }) => {
    await openApp(page, "");
    await run(page, "setUp", FABRIKAM);
    const { team } = await pages(page);
    // As 4a left it on the test site: unique, with a customer group's Read.
    await page.evaluate(
      ([id]) => {
        const g = (Id: number, Title: string) => ({
          Id,
          Title,
          PrincipalType: 8,
        });
        (
          window as unknown as {
            __identityProvider: {
              seedResourceSecurable(r: unknown, s: unknown): void;
            };
          }
        ).__identityProvider.seedResourceSecurable(
          { kind: "item", list: "Site Pages", id },
          {
            unique: true,
            assignments: [
              { member: g(3, "Tracker Owners"), roles: ["Full Control"] },
              { member: g(60, "Contoso (customer)"), roles: ["Read"] },
            ],
          },
        );
      },
      [team] as const,
    );
    const check = await run(page, "check", FABRIKAM);
    expect(drifted(check)).toEqual(["Team page"]);
    const repaired = await run(page, "setUp", FABRIKAM);
    expect(repaired.problems).toEqual([]);
    expect(repaired.state).toBe("set-up");
    const after = await held(page, {
      kind: "item",
      list: "Site Pages",
      id: team,
    });
    expect(after.unique).toBe(false);
    expect(after.grants).not.toContain("60:Read");
  });

  test("without a portal page, setting up says so", async ({ page }) => {
    await openApp(page, "?portalPage=none");
    const r = await run(page, "setUp", FABRIKAM);
    expect(r.problems).toContain(
      "The customer portal page (CustomerPortal.aspx) is missing from Site Pages.",
    );
    expect(drifted(r)).toEqual(["Portal page"]);
    expect(r.state).toBe("drifted");
  });

  test("setting up again stages nothing", async ({ page }) => {
    await openApp(page, "");
    await run(page, "setUp", FABRIKAM);
    const before = await calls(page);
    const again = await run(page, "setUp", FABRIKAM);
    expect(again.state).toBe("set-up");
    expect(await calls(page)).toEqual(before);
  });

  test("a drifted folder is named by the check and put back by set up", async ({
    page,
  }) => {
    await openApp(page, "");
    const first = await run(page, "setUp", FABRIKAM);
    const groupId = first.customer.GroupId!;
    const tasks = await folderId(page, "tasks", "customer-2");
    // Someone removed the group's Read on the Tasks folder.
    await page.evaluate(
      ([id]) => {
        const p = { Id: 3, Title: "Tracker Owners", PrincipalType: 8 };
        const t = { Id: 5, Title: "Tracker Members", PrincipalType: 8 };
        (
          window as unknown as {
            __identityProvider: {
              seedResourceSecurable(r: unknown, s: unknown): void;
            };
          }
        ).__identityProvider.seedResourceSecurable(
          { kind: "item", list: "Tasks", id },
          {
            unique: true,
            assignments: [
              { member: p, roles: ["Full Control"] },
              { member: t, roles: ["Full Control"] },
            ],
          },
        );
      },
      [tasks] as const,
    );
    const before = await calls(page);
    const check = await run(page, "check", FABRIKAM);
    expect(check.state).toBe("drifted");
    expect(drifted(check)).toEqual(["Tasks folder"]);
    expect(await calls(page)).toEqual(before); // a check changes nothing

    const repaired = await run(page, "setUp", FABRIKAM);
    expect(repaired.state).toBe("set-up");
    expect(
      (await held(page, { kind: "item", list: "Tasks", id: tasks })).grants,
    ).toContain(`${groupId}:Read`);
  });

  test("a folder whose re-read fails after its break is reported, and the others are set up", async ({
    page,
  }) => {
    await openApp(page, "");
    await page.evaluate(async () => {
      const w = window as unknown as {
        __ctx: { tasks: { ensureFolderAsync(p: string): Promise<string> } };
      };
      await w.__ctx.tasks.ensureFolderAsync("customer-2");
    });
    const tasks = await folderId(page, "tasks", "customer-2");
    // The Tasks folder's second read — the one after its break — fails.
    await page.evaluate((id) => {
      const ids = (
        window as unknown as {
          __identityProvider: {
            getSecurableAsync(r: Record<string, unknown>): Promise<unknown>;
          };
        }
      ).__identityProvider;
      const read = ids.getSecurableAsync.bind(ids);
      let reads = 0;
      ids.getSecurableAsync = (r) => {
        if (r["kind"] === "item" && r["list"] === "Tasks" && r["id"] === id) {
          reads += 1;
          if (reads === 2) return Promise.reject(new Error("Throttled"));
        }
        return read(r);
      };
    }, tasks);

    const r = await run(page, "setUp", FABRIKAM);
    const groupId = r.customer.GroupId!;
    expect(r.problems).toEqual([
      "Tasks folder: its permissions could not be read again after its inheritance was broken (Throttled), so nothing more was granted on it.",
    ]);
    expect(drifted(r)).toEqual(["Tasks folder"]);
    const milestones = await folderId(page, "milestones", "customer-2");
    expect(
      (await held(page, { kind: "item", list: "Milestones", id: milestones }))
        .grants,
    ).toContain(`${groupId}:Read`);
  });

  test("a site that inherits from its parent is left alone, and set up says where to grant the team", async ({
    page,
  }) => {
    await openApp(page, "");
    await page.evaluate(() => {
      const g = (Id: number, Title: string) => ({
        Id,
        Title,
        PrincipalType: 8,
      });
      (
        window as unknown as {
          __identityProvider: {
            seedResourceSecurable(r: unknown, s: unknown): void;
          };
        }
      ).__identityProvider.seedResourceSecurable(
        { kind: "web" },
        {
          unique: false,
          assignments: [
            { member: g(3, "Tracker Owners"), roles: ["Full Control"] },
            { member: g(5, "Tracker Members"), roles: ["Edit"] },
            { member: g(4, "Tracker Visitors"), roles: ["Read"] },
          ],
        },
      );
    });
    const r = await run(page, "setUp", FABRIKAM);
    expect(r.problems).toEqual([
      "This site inherits its permissions from its parent site; give the team Full Control there.",
    ]);
    expect(
      (await calls(page)).filter((c) =>
        /^(addRole|removeRole|breakInheritance|resetInheritance):web:/.test(c),
      ),
    ).toEqual([]);
  });

  test("the site's team grant never revokes: a grant made on the site while set up runs stays", async ({
    page,
  }) => {
    await openApp(page, "");
    // The site's first read (the one desired states are built from) has no Visitors; every
    // later read shows them holding Read on it, granted while set up ran.
    await page.evaluate(() => {
      type Snap = { RoleAssignments: { Member: { Id: number } }[] };
      const ids = (
        window as unknown as {
          __identityProvider: {
            getSecurableAsync(r: Record<string, unknown>): Promise<Snap>;
          };
        }
      ).__identityProvider;
      const read = ids.getSecurableAsync.bind(ids);
      let first = true;
      ids.getSecurableAsync = async (r) => {
        const s = await read(r);
        if (r["kind"] !== "web" || !first) return s;
        first = false;
        return {
          ...s,
          RoleAssignments: s.RoleAssignments.filter((a) => a.Member.Id !== 4),
        };
      };
    });
    await run(page, "setUp", FABRIKAM);
    const made = await calls(page);
    expect(made.filter((c) => c.startsWith("removeRole:web:"))).toEqual([]);
    expect(made).toContain("addRole:web:5:1073741829");
  });

  test("a folder whose break is refused gets no customer grant, here or above it", async ({
    page,
  }) => {
    await openApp(page, "");
    // The folders come first, so the refused break is set up before anything is applied.
    await page.evaluate(async () => {
      const w = window as unknown as {
        __ctx: { tasks: { ensureFolderAsync(p: string): Promise<string> } };
      };
      await w.__ctx.tasks.ensureFolderAsync("customer-2");
    });
    const tasks = await folderId(page, "tasks", "customer-2");
    await page.evaluate((key) => {
      (
        window as unknown as { __identityProvider: { failBreakOn: string } }
      ).__identityProvider.failBreakOn = key;
    }, `item:Tasks:${tasks}`);

    const r = await run(page, "setUp", FABRIKAM);
    const groupId = r.customer.GroupId!;
    const made = await calls(page);
    // Only the team and the owners — Full Control on the site already — were granted on
    // the still-inheriting folder; the customer group never was.
    const onFolder = made.filter((c) =>
      c.startsWith(`addRole:item:Tasks:${tasks}:`),
    );
    expect(onFolder.length).toBeGreaterThan(0);
    expect(onFolder.every((c) => /:(3|5):1073741829$/.test(c))).toBe(true);
    expect(made).not.toContain(`addRole:list:Tasks:${groupId}:1073741826`);
    expect(r.state).toBe("drifted");
    expect(r.problems.join("\n")).toContain(
      "Tasks folder: it still inherits its permissions",
    );
  });

  test("set up all: the shared lists grant every customer group", async ({
    page,
  }) => {
    await openApp(page, "");
    const reports = await page.evaluate(async () => {
      const access = (
        window as unknown as {
          __access: { setUpAll(): Promise<Report[]> };
        }
      ).__access;
      return JSON.parse(JSON.stringify(await access.setUpAll())) as Report[];
    });
    expect(reports.map((r) => r.state)).toEqual(["set-up", "set-up"]);
    const groups = reports.map((r) => r.customer.GroupId);
    expect(groups[0]).toBe(60);
    const tags = await held(page, { kind: "list", list: "Tags" });
    for (const g of groups) expect(tags.grants).toContain(`${g}:Read`);
  });

  test("statuses in a customer's folder: a draft becomes team-only, a submitted one inherits again", async ({
    page,
  }) => {
    await openApp(page, "");
    await run(page, "setUp", CONTOSO);
    const [draft, submitted] = await page.evaluate(() => {
      const w = window as unknown as {
        __provider: { seedRow(l: unknown, r: unknown): number };
        __identityProvider: {
          seedResourceSecurable(r: unknown, s: unknown): void;
        };
      };
      const list = { kind: "title", value: "ProjectStatuses" };
      const where = "/sites/dev/ProjectStatuses/customer-1";
      const d = w.__provider.seedRow(list, {
        Title: "Portal — draft",
        Month: "2026-11",
        State: "Draft",
        __folder: where,
      });
      const s = w.__provider.seedRow(list, {
        Title: "Portal — submitted",
        Month: "2026-10",
        State: "Submitted",
        __folder: where,
      });
      w.__identityProvider.seedResourceSecurable(
        { kind: "item", list: "ProjectStatuses", id: s },
        {
          unique: true,
          assignments: [
            {
              member: { Id: 5, Title: "Tracker Members", PrincipalType: 8 },
              roles: ["Full Control"],
            },
          ],
        },
      );
      return [d, s];
    });
    const check = await run(page, "check", CONTOSO);
    expect(drifted(check).sort()).toEqual(
      ['Status "Portal — draft"', 'Status "Portal — submitted"'].sort(),
    );
    const r = await run(page, "setUp", CONTOSO);
    expect(r.state).toBe("set-up");
    expect(
      await held(page, { kind: "item", list: "ProjectStatuses", id: draft }),
    ).toEqual({ unique: true, grants: ["3:Full Control", "5:Full Control"] });
    expect(
      (
        await held(page, {
          kind: "item",
          list: "ProjectStatuses",
          id: submitted,
        })
      ).unique,
    ).toBe(false);
  });

  test("a status of an internal project is left alone; a failed read reports failed", async ({
    page,
  }) => {
    await openApp(page, "");
    const sync = (id: number) =>
      page.evaluate(
        (id) =>
          (
            window as unknown as {
              __access: { sync(id: number): Promise<string> };
            }
          ).__access.sync(id),
        id,
      );
    const before = await calls(page);
    expect(await sync(3)).toBe("ok"); // Vendor audit's draft: an internal project
    expect(await calls(page)).toEqual(before);

    const statusId = await page.evaluate(() => {
      const w = window as unknown as {
        __provider: { seedRow(l: unknown, r: unknown): number };
        __identityProvider: { failNext(op: string): void };
      };
      const project = w.__provider.seedRow(
        { kind: "title", value: "Projects" },
        { Title: "Portal", Status: "Active", Priority: "Low", CustomerId: 1 },
      );
      return w.__provider.seedRow(
        { kind: "title", value: "ProjectStatuses" },
        {
          Title: "Portal — draft",
          Month: "2026-11",
          State: "Draft",
          ProjectId: project,
        },
      );
    });
    await page.evaluate(() =>
      (
        window as unknown as {
          __identityProvider: { failNext(op: string): void };
        }
      ).__identityProvider.failNext("getSecurable"),
    );
    expect(await sync(statusId)).toBe("failed");
    expect(await sync(statusId)).toBe("ok");
    expect(
      await held(page, { kind: "item", list: "ProjectStatuses", id: statusId }),
    ).toEqual({ unique: true, grants: ["3:Full Control", "5:Full Control"] });
  });
});
