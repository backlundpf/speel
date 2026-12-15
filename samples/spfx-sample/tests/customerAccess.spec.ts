import { test, expect } from "./fixtures/auth.fixtures";
import { loadEnv } from "./helpers/env";
import { ProjectDashboardPage } from "./pages/projectDashboard.page";

/**
 * E2E (live): customer access, proved by what SharePoint says a probe user may do — not by
 * reading back the grants the code wrote. On the admin page: two throwaway customers are set
 * up, the probe joins the first one's group, and the first gets a program and a project with
 * a task, a milestone, a submitted and a draft status, a file and a risk. The probe may then
 * view exactly the customer's records, its Customer row, the Tags, shared-views and
 * user-settings lists and the customer portal's page — not the team's page, the draft, the risk, an internal project, the
 * other customer's folder, or the comments and reports lists — and edit none of them but its own settings. A
 * second set up on the result finds nothing to do.
 * Submitting the draft opens it to the probe.
 *
 * The probe is SP_PROBE_LOGIN if set; else the first site user with an email who is not the
 * signed-in account, not a site admin and not in the site's Owners, Members or Visitors. With
 * no such user, the same checks ask what the customer's group itself holds on each resource
 * (an inheriting resource reports its parent's assignments); the test records which way ran. Everything the test
 * makes is removed in `finally`, groups and folders included.
 */

type Kind = "viewListItems" | "editListItems";
type Res =
  { kind: "list"; list: string } | { kind: "item"; list: string; id: number };
interface Check {
  name: string;
  resource: Res;
  view: boolean;
  /** Edit access expected; default false. */
  edit?: boolean;
}
interface Made {
  customers: number[];
  groups: number[];
  programs: number[];
  projects: number[];
  tasks: number[];
  milestones: number[];
  statuses: number[];
  risks: number[];
  artifacts: number[];
  probe: string | null;
}
const PREFIX = "Probe Customer zz";

test("customer access: a customer's group reads its own projects and nothing else", async ({
  authPage,
}) => {
  test.setTimeout(600_000);
  const web = loadEnv().baseURL;
  await new ProjectDashboardPage(authPage).open("admin");
  await authPage.waitForFunction(
    () =>
      !!(window as unknown as { pd?: { customerAccess?: unknown } }).pd
        ?.customerAccess,
    undefined,
    { timeout: 60_000 },
  );

  try {
    const run = await authPage.evaluate(
      async ({ web, probeLogin, prefix }) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const pd = (window as any).pd;
        const access = pd.customerAccess;
        const identity = access.identity;
        const made: Made = {
          customers: [],
          groups: [],
          programs: [],
          projects: [],
          tasks: [],
          milestones: [],
          statuses: [],
          risks: [],
          artifacts: [],
          probe: null,
        };
        // Kept on the page as it grows, so teardown finds it even if this throws.
        (window as unknown as { __caMade: Made }).__caMade = made;
        const get = async (path: string) => {
          const r = await fetch(`${web}${path}`, {
            headers: { Accept: "application/json;odata=nometadata" },
            credentials: "include",
          });
          if (!r.ok) throw new Error(`${path}: ${r.status}`);
          return r.json();
        };

        // The probe: a plain site user, outside the site's own groups.
        const me = await identity.users.me();
        let probe: string | null = probeLogin;
        if (!probe) {
          const { owners, members, visitors } =
            await identity.groups.associated();
          const staff = new Set<number>();
          for (const g of [owners, members, visitors].filter(Boolean))
            for (const u of await identity.groups.members(g)) staff.add(u.Id);
          const users = (
            await get(
              "/_api/web/siteusers?$select=Id,LoginName,Email,PrincipalType,IsSiteAdmin",
            )
          ).value as {
            Id: number;
            LoginName: string;
            Email: string;
            PrincipalType: number;
            IsSiteAdmin: boolean;
          }[];
          probe =
            users.find(
              (u) =>
                u.PrincipalType === 1 &&
                !!u.Email &&
                !u.IsSiteAdmin &&
                u.Id !== me.Id &&
                !staff.has(u.Id),
            )?.LoginName ?? null;
        }
        // No such user (a site where everyone is staff or a site admin): ask what the
        // customer's GROUP holds instead — the same questions, answered from assignments.

        // Two customers, both set up.
        const stamp = Date.now();
        const mine = Object.assign(new pd.Customer(), {
          Title: `${prefix} ${stamp}`,
        });
        const other = Object.assign(new pd.Customer(), {
          Title: `${prefix} ${stamp} other`,
        });
        pd.ctx.customers.add(mine);
        pd.ctx.customers.add(other);
        await pd.ctx.saveChangesAsync();
        made.customers.push(mine.Id, other.Id);
        const reports = [];
        for (const id of made.customers) {
          const r = await access.setUp(id);
          if (r.customer.GroupId) made.groups.push(r.customer.GroupId);
          reports.push({
            state: r.state,
            problems: r.problems,
            drift: r.checks
              .filter(
                (c: { report: { status: string } }) =>
                  c.report.status !== "matches",
              )
              .map((c: { name: string }) => c.name),
          });
        }
        const groupId = made.groups[0]!;
        if (probe) {
          identity.groups.addMember(groupId, probe);
          await identity.saveChangesAsync();
          made.probe = probe;
        }
        const ask = (resource: unknown, kinds: Kind[]) =>
          probe
            ? access.probe(resource, probe, kinds)
            : access.groupProbe(resource, groupId, kinds);

        // The customer's records, in its folders; a risk (internal-only list).
        const folder = `customer-${mine.Id}`;
        const at = { folder };
        const program = Object.assign(new pd.Programs(), {
          Title: `${prefix} ${stamp} program`,
          CustomerId: mine.Id,
        });
        pd.ctx.programs.add(program, at);
        await pd.ctx.saveChangesAsync();
        made.programs.push(program.Id);
        const due = new Date(Date.now() + 30 * 86_400_000);
        const project = Object.assign(new pd.Project(), {
          Title: `${prefix} ${stamp} project`,
          Status: "Active",
          Priority: "Low",
          DueDate: due,
          IsPublic: false,
          ProgramId: program.Id,
          CustomerId: mine.Id,
        });
        pd.ctx.projects.add(project, at);
        await pd.ctx.saveChangesAsync();
        made.projects.push(project.Id);
        const month = (d: Date) =>
          `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        const now = new Date();
        const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const task = Object.assign(new pd.Tasks(), {
          Title: "Probe task",
          Status: "To Do",
          ProjectId: project.Id,
        });
        const milestone = Object.assign(new pd.Milestone(), {
          Title: "Probe milestone",
          Status: "Planned",
          PlannedDate: due,
          ProjectId: project.Id,
        });
        const submitted = Object.assign(new pd.ProjectStatus(), {
          Title: `${project.Title} — ${month(prev)}`,
          Month: month(prev),
          State: "Submitted",
          Rag: "Green",
          KeyUpdate: "Probe",
          ProjectId: project.Id,
        });
        const draft = Object.assign(new pd.ProjectStatus(), {
          Title: `${project.Title} — ${month(now)}`,
          Month: month(now),
          State: "Draft",
          ProjectId: project.Id,
        });
        pd.ctx.tasks.add(task, at);
        pd.ctx.milestones.add(milestone, at);
        pd.ctx.statuses.add(submitted, at);
        pd.ctx.statuses.add(draft, at);
        const risk = Object.assign(new pd.Risk(), {
          Title: "Probe risk",
          Likelihood: "Low",
          Impact: "Low",
          IsOpen: true,
          ProjectId: project.Id,
        });
        pd.ctx.risks.add(risk);
        await pd.ctx.saveChangesAsync();
        made.tasks.push(task.Id);
        made.milestones.push(milestone.Id);
        made.statuses.push(submitted.Id, draft.Id);
        made.risks.push(risk.Id);
        // A file in the customer's folder (a subfolder inside it, as the Files tab makes).
        const file = Object.assign(new pd.ProjectArtifact(), {
          Title: "Probe file",
          ProjectId: project.Id,
        });
        pd.ctx.artifacts.add(file, {
          folder: `${folder}/Specs`,
          file: { name: `probe-${stamp}.txt`, content: "probe" },
        });
        await pd.ctx.saveChangesAsync();
        made.artifacts.push(file.Id);
        const draftSync = await access.sync(draft.Id);

        // An internal project, at the list's root, on a program with no customer.
        const programs = await pd.ctx.programs.toArrayAsync();
        let internalProgram = programs.find(
          (p: { CustomerId: number | null }) => p.CustomerId == null,
        );
        if (!internalProgram) {
          internalProgram = Object.assign(new pd.Programs(), {
            Title: `${prefix} ${stamp} internal program`,
          });
          pd.ctx.programs.add(internalProgram);
          await pd.ctx.saveChangesAsync();
          made.programs.push(internalProgram.Id);
        }
        const internal = Object.assign(new pd.Project(), {
          Title: `${prefix} ${stamp} internal`,
          Status: "Active",
          Priority: "Low",
          DueDate: due,
          IsPublic: false,
          ProgramId: internalProgram.Id,
        });
        pd.ctx.projects.add(internal);
        await pd.ctx.saveChangesAsync();
        made.projects.push(internal.Id);

        const otherFolder = await pd.ctx.projects.getFolderIdAsync(
          `customer-${other.Id}`,
        );
        const pageId = async (file: string) =>
          (
            await get(
              `/_api/web/lists/getbytitle('Site Pages')/items?$select=Id&$filter=FileLeafRef eq '${file}'`,
            )
          ).value[0]?.Id as number | undefined;
        const page = await pageId("CustomerPortal.aspx");
        const teamPage = await pageId("ProjectDashboard.aspx");

        const item = (list: string, id: number) =>
          ({ kind: "item", list, id }) as const;
        const checks: Check[] = [
          {
            name: "project",
            resource: item("Projects", project.Id),
            view: true,
          },
          { name: "task", resource: item("Tasks", task.Id), view: true },
          {
            name: "milestone",
            resource: item("Milestones", milestone.Id),
            view: true,
          },
          {
            name: "submitted status",
            resource: item("ProjectStatuses", submitted.Id),
            view: true,
          },
          {
            name: "customer row",
            resource: item("Customers", mine.Id),
            view: true,
          },
          {
            name: "program",
            resource: item("Programs", program.Id),
            view: true,
          },
          {
            name: "file",
            resource: item("ProjectArtifacts", file.Id),
            view: true,
          },
          {
            name: "Tags list",
            resource: { kind: "list", list: "Tags" },
            view: true,
          },
          {
            name: "shared views list",
            resource: { kind: "list", list: "Speel Shared Views" },
            view: true,
          },
          {
            name: "user settings list",
            resource: { kind: "list", list: "Speel User Settings" },
            view: true,
            // Contribute by design: customers save their own settings; the list's
            // own-items security keeps them to their own rows.
            edit: true,
          },
          {
            name: "task comments list",
            resource: { kind: "list", list: "TaskComments" },
            view: false,
          },
          {
            name: "monthly reports list",
            resource: { kind: "list", list: "MonthlyReports" },
            view: false,
          },
          {
            name: "report projects list",
            resource: { kind: "list", list: "ReportProjects" },
            view: false,
          },
          {
            name: "portal page",
            resource: item("Site Pages", page ?? 0),
            view: true,
          },
          {
            name: "team page",
            resource: item("Site Pages", teamPage ?? 0),
            view: false,
          },
          {
            name: "draft status",
            resource: item("ProjectStatuses", draft.Id),
            view: false,
          },
          { name: "risk", resource: item("Risks", risk.Id), view: false },
          {
            name: "internal project",
            resource: item("Projects", internal.Id),
            view: false,
          },
          {
            name: "other customer's folder",
            resource: item("Projects", otherFolder ?? 0),
            view: false,
          },
        ];
        const kinds: Kind[] = ["viewListItems", "editListItems"];
        const seen = [];
        for (const c of checks)
          seen.push({
            name: c.name,
            expected: c.view,
            expectedEdit: c.edit ?? false,
            ...(await ask(c.resource, kinds)),
          });

        // Submitting the draft opens it to the customer.
        draft.State = "Submitted";
        draft.Rag = "Green";
        draft.KeyUpdate = "Probe";
        await pd.ctx.saveChangesAsync();
        const submitSync = await access.sync(draft.Id);
        const afterSubmit = await ask(item("ProjectStatuses", draft.Id), [
          "viewListItems",
        ]);

        // A second run on correct state finds nothing to do.
        const again = await access.setUp(mine.Id);
        return {
          mode: probe ? "user" : "group",
          again: {
            state: again.state,
            problems: again.problems,
            drift: again.checks
              .filter(
                (c: { report: { status: string } }) =>
                  c.report.status !== "matches",
              )
              .map((c: { name: string }) => c.name),
          },
          reports,
          page: page ?? null,
          teamPage: teamPage ?? null,
          otherFolder,
          draftSync,
          submitSync,
          seen,
          afterSubmit,
        };
      },
      {
        web,
        probeLogin: process.env["SP_PROBE_LOGIN"] ?? null,
        prefix: PREFIX,
      },
    );

    test.info().annotations.push({
      type: "probe",
      description:
        run.mode === "user"
          ? "effective permissions of a site user in the customer's group"
          : "no site user outside the staff groups: the customer group's own assignments",
    });
    for (const r of run.reports) {
      expect(r.problems).toEqual([]);
      expect(r.drift).toEqual([]);
      expect(r.state).toBe("set-up");
    }
    expect(run.page, "Site Pages has CustomerPortal.aspx").not.toBeNull();
    expect(run.teamPage, "Site Pages has ProjectDashboard.aspx").not.toBeNull();
    expect(run.otherFolder).not.toBeNull();
    expect(run.draftSync).toBe("ok");
    for (const s of run.seen) {
      expect(s.viewListItems, `probe views ${s.name}`).toBe(s.expected);
      expect(s.editListItems, `probe edits ${s.name}`).toBe(s.expectedEdit);
    }
    expect(run.submitSync).toBe("ok");
    expect(run.again).toEqual({ state: "set-up", problems: [], drift: [] });
    expect(
      run.afterSubmit.viewListItems,
      "probe views the submitted draft",
    ).toBe(true);
  } finally {
    await authPage.evaluate(
      async ({ web }) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const pd = (window as any).pd;
        const made = (window as unknown as { __caMade?: Made }).__caMade;
        if (!made) return;
        const identity = pd.customerAccess.identity;
        const errors: string[] = [];
        const attempt = async (what: string, f: () => Promise<unknown>) => {
          try {
            await f();
          } catch (e) {
            errors.push(
              `${what}: ${e instanceof Error ? e.message : String(e)}`,
            );
          }
        };
        const digest = async () =>
          (
            await (
              await fetch(`${web}/_api/contextinfo`, {
                method: "POST",
                headers: { Accept: "application/json;odata=nometadata" },
                credentials: "include",
              })
            ).json()
          ).FormDigestValue as string;
        const post = async (path: string) => {
          const r = await fetch(`${web}${path}`, {
            method: "POST",
            headers: {
              Accept: "application/json;odata=nometadata",
              "X-RequestDigest": await digest(),
            },
            credentials: "include",
          });
          if (!r.ok && r.status !== 404)
            throw new Error(`${path}: ${r.status}`);
        };

        if (made.probe && made.groups[0])
          await attempt("probe membership", async () => {
            identity.groups.removeMember(made.groups[0], made.probe);
            await identity.saveChangesAsync();
          });
        // Children first: risks, statuses, milestones, tasks, then projects, programs and
        // customers — each set's rows by id, recycled.
        const order: [keyof Made, string][] = [
          ["artifacts", "artifacts"],
          ["risks", "risks"],
          ["statuses", "statuses"],
          ["milestones", "milestones"],
          ["tasks", "tasks"],
          ["projects", "projects"],
          ["programs", "programs"],
          ["customers", "customers"],
        ];
        for (const [key, set] of order)
          await attempt(key, async () => {
            for (const id of made[key] as number[]) {
              const row = await pd.ctx[set].findAsync(id);
              if (row) pd.ctx[set].remove(row);
            }
            await pd.ctx.saveChangesAsync();
          });
        // The customers' folders, in every customer-visible list.
        const lists = [
          "Projects",
          "Programs",
          "Tasks",
          "Milestones",
          "ProjectStatuses",
          "ProjectArtifacts",
        ];
        for (const list of lists)
          await attempt(`${list} folders`, async () => {
            const root = (
              await (
                await fetch(
                  `${web}/_api/web/lists/getbytitle('${list}')/RootFolder?$select=ServerRelativeUrl`,
                  {
                    headers: { Accept: "application/json;odata=nometadata" },
                    credentials: "include",
                  },
                )
              ).json()
            ).ServerRelativeUrl as string;
            for (const id of made.customers)
              await post(
                `/_api/web/GetFolderByServerRelativePath(decodedurl='${root}/customer-${id}')/recycle()`,
              );
          });
        for (const g of made.groups)
          await attempt(`group ${g}`, () =>
            post(`/_api/web/sitegroups/removebyid(${g})`),
          );
        if (errors.length) console.warn("[customer access] teardown:", errors);
      },
      { web },
    );
  }
});
