// Bundled by tests/app/harness.ts and loaded at http://app.test/. The real tracker app over
// in-memory providers: core's FakeStorageProvider for the lists, identity's
// FakeIdentityProvider for the directory, and settings kept in localStorage.
import * as React from "react";
import * as ReactDOM from "react-dom";
import {
  createTheme,
  getTheme,
  initializeIcons,
  loadTheme,
} from "@fluentui/react";
import { initSpeelDbContext } from "@speel/core";
import { FakeStorageProvider } from "@speel/core/testing";
import {
  initSpeelIdentity,
  createLocalUserSettingsStore,
  resourceKey,
} from "@speel/identity";
import { FakeIdentityProvider } from "@speel/identity/testing";
import { ProjectDashboardContext } from "@/speel/ProjectDashboardContext";
import { TrackerApp } from "@/app/TrackerApp";
import { CustomerPortalApp } from "@/portal/CustomerPortalApp";
import { asCustomer } from "./asCustomer";
import { ReportManagersSetup } from "@/webparts/adminDashboard/components/ReportManagersSetup";
import { CustomerAccessSetup } from "@/webparts/adminDashboard/components/CustomerAccessSetup";
import { ProgramsSetup } from "@/webparts/adminDashboard/components/ProgramsSetup";
import { SpeelProvider, SpeelUIProvider } from "@speel/react";
import { fluentV8Adapter } from "@speel/react/fluent-v8";
import { withShowcase } from "@/showcase";
import { applyThemeTokens } from "@/app/shared/tokens";
import { fillColumn } from "@/app/shared/frame";
import { addMonths, monthKey } from "@/app/status/months";
import { statusTitle } from "@/app/status/statusRules";
import { SitePagesContext } from "@/app/access/SitePagesContext";
import { seedCustomerProjectsAsync } from "@/webparts/adminDashboard/speel/seed";
import {
  checkCustomerAccessAsync,
  setUpAllAsync,
  setUpCustomerAccessAsync,
  syncStatusPermissionsAsync,
} from "@/app/access/customerAccess";

loadTheme(
  createTheme({
    defaultFontStyle: { fontFamily: "'Liberation Sans', Arial, sans-serif" },
  }),
);
// SharePoint registers Fluent's icon font; here the harness serves it from the sample's
// own node_modules (`/fonts/`), so icons draw offline.
initializeIcons("/fonts/");

const day = 24 * 60 * 60 * 1000;
// The fake provider stores TYPED records, so a date column holds a Date.
const inDays = (n: number): Date => new Date(Date.now() + n * day);

/** The fake, plus switches a test flips to make every write of one kind fail as a network
 *  error would, to slow writes down, or to make reads fail once a write has landed. */
class FlakyProvider extends FakeStorageProvider {
  failDeletes = false;
  failUpdates = false;
  failInserts = false;
  /** A list title: each delete in it fails on its own inside the batch (as SharePoint
   *  reports a locked file), while the batch's other operations go through. */
  failDeletesIn: string | null = null;
  /** Each write batch first waits the next delay (ms) taken from this queue. */
  writeDelays: number[] = [];
  /** Once a write succeeds, every read fails: a save that lands while its refresh does not. */
  failReadsAfterWrite = false;
  /** Set by `failReadsAfterWrite`; a test clears it to read storage back. */
  readsFail = false;
  /** A list title: every read of that list fails, while the rest of the app reads fine. */
  failReadsIn: string | null = null;
  /** A list title: any write batch with an operation on that list fails before writing
   *  anything. */
  failWritesIn: string | null = null;
  /** A list title: each update in it fails on its own inside the batch, while the batch's
   *  other operations go through (a save that half lands). */
  failUpdatesIn: string | null = null;
  /** Runs once, before the next write batch: something written elsewhere meanwhile. */
  beforeWrite: (() => void) | null = null;
  private readGate<T>(
    read: () => Promise<T>,
    ...sources: { value?: unknown }[]
  ): Promise<T> {
    return this.readsFail ||
      (this.failReadsIn !== null &&
        sources.some((s) => s.value === this.failReadsIn))
      ? Promise.reject(new Error("Simulated network failure"))
      : read();
  }
  override getItemsByIdsAsync(
    ...args: Parameters<FakeStorageProvider["getItemsByIdsAsync"]>
  ): ReturnType<FakeStorageProvider["getItemsByIdsAsync"]> {
    return this.readGate(() => super.getItemsByIdsAsync(...args), args[0]);
  }
  override getItemsPagedAsync(
    ...args: Parameters<FakeStorageProvider["getItemsPagedAsync"]>
  ): ReturnType<FakeStorageProvider["getItemsPagedAsync"]> {
    return this.readGate(() => super.getItemsPagedAsync(...args), args[0]);
  }
  override executeReadBatchAsync(
    ...args: Parameters<FakeStorageProvider["executeReadBatchAsync"]>
  ): ReturnType<FakeStorageProvider["executeReadBatchAsync"]> {
    return this.readGate(
      () => super.executeReadBatchAsync(...args),
      ...args[0].map((op) => op.source),
    );
  }
  override async executeBatchAsync(
    ...args: Parameters<FakeStorageProvider["executeBatchAsync"]>
  ): ReturnType<FakeStorageProvider["executeBatchAsync"]> {
    const [ops] = args;
    const hook = this.beforeWrite;
    this.beforeWrite = null;
    hook?.();
    for (const op of ops)
      if (op.kind === "update" && op.list.value === this.failUpdatesIn)
        this.failOn(op.clientToken, {
          status: 500,
          body: { error: { message: "Simulated update failure." } },
        });
    for (const op of ops)
      if (op.kind === "delete" && op.list.value === this.failDeletesIn)
        this.failOn(op.clientToken, {
          status: 423,
          body: { error: { message: "The file is locked for editing." } },
        });
    const failing = (kind: string): boolean =>
      ops.some((op) => op.kind === kind);
    if (
      (this.failWritesIn !== null &&
        ops.some(
          (op) => "list" in op && op.list.value === this.failWritesIn,
        )) ||
      (this.failDeletes && failing("delete")) ||
      (this.failUpdates && failing("update")) ||
      (this.failInserts && failing("insert"))
    )
      throw new Error("Simulated network failure");
    const delay = this.writeDelays.shift();
    if (delay) await new Promise((r) => setTimeout(r, delay));
    const results = await super.executeBatchAsync(...args);
    if (this.failReadsAfterWrite) this.readsFail = true;
    return results;
  }
}

const provider = new FlakyProvider();
// `?failReadsIn=<list>` fails that list's reads from the first one: a load that never worked.
provider.failReadsIn = new URLSearchParams(window.location.search).get(
  "failReadsIn",
);
const title = (value: string) => ({ kind: "title", value }) as const;
const projects = title("Projects");
const programs = title("Programs");
// Avery is both a site user (person columns, comment authors) and the identity user.
provider.seedPrincipal({
  Id: 7,
  Title: "Avery Park",
  LoginName: "i:0#.f|membership|avery@contoso.com",
  Email: "avery@contoso.com",
  PrincipalType: 1,
});
const programId = provider.seedRow(programs, { Title: "Northwind rollout" });
// Two customers, each with a program of its own. Contoso is set up for access (its group,
// 60, is stored); Fabrikam is not. No fixture project has a customer yet.
const customers = title("Customers");
const contoso = provider.seedRow(customers, { Title: "Contoso", GroupId: 60 });
const fabrikam = provider.seedRow(customers, { Title: "Fabrikam" });
const contosoProgram = provider.seedRow(programs, {
  Title: "Contoso portal",
  CustomerId: contoso,
});
provider.seedRow(programs, { Title: "Fabrikam rollout", CustomerId: fabrikam });
const base = { Priority: "Medium", ProgramId: programId };
const intranet = provider.seedRow(projects, {
  ...base,
  Title: "Intranet refresh",
  Objective: "Replace the intranet home page",
  Status: "Active",
  OwnerId: 7,
  DueDate: inDays(30),
});
const vendor = provider.seedRow(projects, {
  ...base,
  Title: "Vendor audit",
  Status: "Active",
  DueDate: inDays(-3),
});
const legacy = provider.seedRow(projects, {
  ...base,
  Title: "Legacy archive",
  Status: "Complete",
  DueDate: inDays(-60),
  Budget: 1000,
});

// The Intranet refresh workspace: tasks in every board column, a comment, two milestones and
// a file in a folder. Vendor audit has one task, so a query that forgets its project filter
// shows it.
const tasks = title("Tasks");
provider.seedRow(tasks, {
  Title: "Draft wireframes",
  Status: "Done",
  ProjectId: intranet,
});
const buildHome = provider.seedRow(tasks, {
  Title: "Build home page",
  Status: "In Progress",
  AssignedToId: 7,
  DueDate: inDays(5),
  ProjectId: intranet,
});
provider.seedRow(tasks, {
  Title: "Content audit",
  Status: "To Do",
  DueDate: inDays(-2),
  ProjectId: intranet,
});
provider.seedRow(tasks, {
  Title: "Accessibility review",
  Status: "Blocked",
  ProjectId: intranet,
});
provider.seedRow(tasks, {
  Title: "Collect contracts",
  Status: "To Do",
  ProjectId: vendor,
});
provider.seedRow(title("TaskComments"), {
  Body: "Header is done",
  TaskId: buildHome,
  AuthorId: 7,
  Created: inDays(-1),
});
const milestones = title("Milestones");
provider.seedRow(milestones, {
  Title: "Design sign-off",
  Status: "Complete",
  PlannedDate: inDays(-10),
  ActualDate: inDays(-9),
  Significant: true,
  ProjectId: intranet,
});
provider.seedRow(milestones, {
  Title: "Go live",
  Status: "Planned",
  PlannedDate: inDays(25),
  Significant: true,
  ProjectId: intranet,
});
provider.seedRow(title("ProjectArtifacts"), {
  Title: "Brief",
  FileLeafRef: "brief.docx",
  FileDirRef: "/sites/x/ProjectArtifacts/Specs",
  FileRef: "/sites/x/ProjectArtifacts/Specs/brief.docx",
  ProjectId: intranet,
});

// Risks across the bands, on three projects (ids R-01 to R-05 in this order): two open and
// one closed on Intranet refresh, one on Vendor audit, and one open risk on a Complete
// project, which the register leaves out. R-01 has an overdue mitigation; R-02's has a
// written-in strategy.
const risks = title("Risks");
const vendorDelays = provider.seedRow(risks, {
  Title: "Vendor delays",
  Likelihood: "High",
  Impact: "High",
  OwnerId: 7,
  IsOpen: true,
  ProjectId: intranet,
});
const contentLate = provider.seedRow(risks, {
  Title: "Content not ready",
  Likelihood: "Medium",
  Impact: "Low",
  IsOpen: true,
  ProjectId: intranet,
});
provider.seedRow(risks, {
  Title: "Budget overrun",
  Likelihood: "Low",
  Impact: "High",
  OwnerId: 7,
  IsOpen: false,
  ClosedDate: inDays(-2),
  ProjectId: intranet,
});
provider.seedRow(risks, {
  Title: "Missing contracts",
  Likelihood: "Medium",
  Impact: "Medium",
  IsOpen: true,
  ProjectId: vendor,
});
provider.seedRow(risks, {
  Title: "Archive format obsolete",
  Likelihood: "High",
  Impact: "Medium",
  IsOpen: true,
  ProjectId: legacy,
});
const mitigations = title("Mitigations");
provider.seedRow(mitigations, {
  Strategy: "Reduce",
  ActionPlan: "Weekly vendor check-in",
  DueDate: inDays(-3),
  Status: "In progress",
  OwnerId: 7,
  RiskId: vendorDelays,
});
provider.seedRow(mitigations, {
  Strategy: "Transfer",
  ActionPlan: "Penalty clause in the contract",
  DueDate: inDays(10),
  Status: "Not started",
  RiskId: vendorDelays,
});
provider.seedRow(mitigations, {
  Strategy: "Escalate to the sponsor",
  ActionPlan: "Raise at the steering meeting",
  DueDate: inDays(5),
  Status: "Not started",
  RiskId: contentLate,
});

// Monthly statuses (item ids 1 to 4 in this order), relative to this month M: Intranet
// refresh submitted M-2 Green and M-1 Yellow (its health), Vendor audit has only an M draft
// (its health stays the schedule's), and the Complete Legacy archive's M-1 is Locked.
const statuses = title("ProjectStatuses");
const M = monthKey(new Date());
const status = (
  projectId: number,
  project: string,
  month: string,
  row: Record<string, unknown>,
) =>
  provider.seedRow(statuses, {
    Title: statusTitle(project, month),
    Month: month,
    ProjectId: projectId,
    ...row,
  });
status(intranet, "Intranet refresh", addMonths(M, -2), {
  State: "Submitted",
  Rag: "Green",
  PercentComplete: 20,
  KeyUpdate: "Wireframes signed off",
  Progress: "Wireframes reviewed with the sponsor",
  Issues: "Content owners not named",
  NextSteps: "Start the home page build",
});
status(intranet, "Intranet refresh", addMonths(M, -1), {
  State: "Submitted",
  Rag: "Yellow",
  PercentComplete: 25,
  KeyUpdate: "Build under way; content is late",
  Progress: "Home page build started",
  Issues: "Content audit is overdue",
  NextSteps: "Finish the home page build",
});
status(vendor, "Vendor audit", M, { State: "Draft", PercentComplete: 0 });
status(legacy, "Legacy archive", addMonths(M, -1), {
  State: "Locked",
  Rag: "Green",
  PercentComplete: 100,
  KeyUpdate: "Archive closed out",
});

// A finalised report for M-3, frozen when the tracker looked different: its one project
// ("Old intranet", id 99) has since been deleted, and it carries a risk (R-09) that no longer
// exists. The JSON columns are stored as the codec writes them: strings, ISO dates.
const M3 = addMonths(M, -3);
const endOfM3 = new Date(Number(M3.slice(0, 4)), Number(M3.slice(5, 7)), 0, 17);
const oldReport = provider.seedRow(title("MonthlyReports"), {
  Title: `Report ${M3}`,
  Month: M3,
  State: "Finalised",
  FinalisedById: 7,
  FinalisedAt: endOfM3,
  Summary: JSON.stringify({
    Version: 1,
    GeneratedAt: endOfM3.toISOString(),
    ActiveProjects: 1,
    OnTrack: 1,
    AtRisk: 0,
    OffTrack: 0,
    NoStatus: 0,
    OpenHighRisks: 1,
    MilestonesCompleted: 0,
  }),
  Risks: JSON.stringify([
    {
      RiskId: "R-01",
      Title: "Vendor delays",
      Project: "Intranet refresh",
      Likelihood: "Medium",
      Impact: "High",
      Score: 6,
      Rating: "High",
      Owner: "Avery Park",
      Trend: "—",
      State: "Open",
    },
    {
      RiskId: "R-02",
      Title: "Content not ready",
      Project: "Intranet refresh",
      Likelihood: "Medium",
      Impact: "Low",
      Score: 2,
      Rating: "Low",
      Owner: null,
      Trend: "—",
      State: "Open",
    },
    {
      RiskId: "R-09",
      Title: "Old risk",
      Project: "Old intranet",
      Likelihood: "Low",
      Impact: "Low",
      Score: 1,
      Rating: "Low",
      Owner: null,
      Trend: "—",
      State: "Open",
    },
  ]),
  Mitigations: JSON.stringify([
    {
      RiskId: "R-01",
      Strategy: "Reduce",
      ActionPlan: "Weekly vendor check-in",
      Owner: "Avery Park",
      DueDate: null,
      Status: "In progress",
    },
  ]),
  Milestones: JSON.stringify([]),
  Tasks: JSON.stringify([]),
});
provider.seedRow(title("ReportProjects"), {
  Title: "Old intranet",
  ProjectId: 99,
  ReportId: oldReport,
  Entry: JSON.stringify({
    ProjectId: 99,
    Title: "Old intranet",
    Owner: "Avery Park",
    Rag: "Green",
    PercentComplete: 10,
    KeyUpdate: "Kick-off done",
    Objective: "Replace the old intranet",
    Progress: "Kick-off held",
    Issues: "",
    NextSteps: "Plan the build",
    Submitted: true,
  }),
});

const ctx = initSpeelDbContext(ProjectDashboardContext, (b) =>
  b.useProvider(provider),
);
// Handles for tests: flip `provider.failDeletes`, inspect the context's pending changes.
Object.assign(window, { __provider: provider, __ctx: ctx });

/** Identity's fake, kept in step with core's: a group it creates (or re-owns) is also a site
 *  group the context can read (as one SharePoint web is both). `failGroupCreate` makes a
 *  create fail. */
class LinkedIdentityProvider extends FakeIdentityProvider {
  failGroupCreate = false;
  readonly #groupTitles = new Map<number, string>();
  readonly #descriptions = new Map<number, string>();
  /** A site group in both fakes. */
  linkGroup(
    id: number,
    groupTitle: string,
    ownerId?: number,
    description?: string,
  ): void {
    this.#groupTitles.set(id, groupTitle);
    if (description !== undefined) this.#descriptions.set(id, description);
    const known = this.#descriptions.get(id);
    provider.seedPrincipal({
      Id: id,
      Title: groupTitle,
      LoginName: groupTitle,
      PrincipalType: 8,
      ...(ownerId !== undefined ? { OwnerId: ownerId } : {}),
      ...(known !== undefined ? { Description: known } : {}),
    });
  }
  override async createGroupAsync(
    groupTitle: string,
    description?: string,
  ): Promise<Record<string, unknown>> {
    if (this.failGroupCreate) throw new Error("Simulated network failure");
    const rec = await super.createGroupAsync(groupTitle, description);
    this.linkGroup(rec.Id as number, String(rec.Title), undefined, description);
    return rec;
  }
  /** A resource key ("item:Tasks:6"): breaking its inheritance fails, as a refused
   *  request would, while the batch's other operations go through. */
  failBreakOn: string | null = null;
  override executeBatchAsync(
    ...args: Parameters<FakeIdentityProvider["executeBatchAsync"]>
  ): ReturnType<FakeIdentityProvider["executeBatchAsync"]> {
    const [ops] = args;
    const refused = (op: (typeof ops)[number]): boolean =>
      op.kind === "breakInheritance" &&
      this.failBreakOn !== null &&
      resourceKey(op.resource) === this.failBreakOn;
    if (!ops.some(refused)) return super.executeBatchAsync(...args);
    return Promise.all(
      ops.map(async (op) =>
        refused(op)
          ? {
              kind: "failure" as const,
              clientToken: op.clientToken,
              status: 403,
              body: "Access denied.",
            }
          : (await super.executeBatchAsync([op]))[0]!,
      ),
    );
  }
  override async setGroupOwnerAsync(
    groupId: number,
    ownerId: number,
  ): Promise<void> {
    await super.setGroupOwnerAsync(groupId, ownerId);
    this.linkGroup(
      groupId,
      this.#groupTitles.get(groupId) ?? `group ${groupId}`,
      ownerId,
    );
  }
}

const avery = {
  Id: 7,
  Title: "Avery Park",
  LoginName: "i:0#.f|membership|avery@contoso.com",
  Email: "avery@contoso.com",
};
const identityProvider = new LinkedIdentityProvider();
identityProvider.seedUser(avery);
identityProvider.setCurrentUser(avery);
// "Report Managers" (group 50), with Avery in it. `?reportGroup=other` leaves Avery out;
// `?reportGroup=none` has no such group.
const reportGroup = new URLSearchParams(window.location.search).get(
  "reportGroup",
);
if (reportGroup !== "none") {
  provider.seedPrincipal({
    Id: 50,
    Title: "Report Managers",
    LoginName: "Report Managers",
    PrincipalType: 8,
  });
  identityProvider.seedGroup({ Id: 50, Title: "Report Managers" });
  if (reportGroup !== "other") identityProvider.seedMembership(50, 7);
}
// The web's own groups and roles, for Customer access: Owners (3) and Members (5) — the
// team, at Edit until access is set up — and Visitors (4). Contoso's group (60) exists.
const site = {
  owners: { Id: 3, Title: "Tracker Owners" },
  members: { Id: 5, Title: "Tracker Members" },
  visitors: { Id: 4, Title: "Tracker Visitors" },
};
for (const g of [
  ...Object.values(site),
  { Id: 60, Title: "Contoso (customer)" },
]) {
  identityProvider.seedGroup(g);
  identityProvider.linkGroup(g.Id, g.Title, g.Id === 60 ? 3 : undefined);
}
identityProvider.seedAssociatedGroups(site);
identityProvider.seedMembership(3, 7);
for (const [Id, Name, RoleTypeKind] of [
  [1073741829, "Full Control", 5],
  [1073741830, "Edit", 6],
  [1073741827, "Contribute", 3],
  [1073741826, "Read", 2],
] as const)
  identityProvider.seedRoleDefinition({ Id, Name, RoleTypeKind });
const principal = (g: { Id: number; Title: string }) =>
  ({ ...g, PrincipalType: 8 }) as never;
identityProvider.seedResourceSecurable(
  { kind: "web" },
  {
    unique: true,
    assignments: [
      { member: principal(site.owners), roles: ["Full Control"] },
      { member: principal(site.members), roles: ["Edit"] },
      { member: principal(site.visitors), roles: ["Read"] },
    ],
  },
);
// The signed-in user may manage the site's permissions (Admin's Customer access card),
// unless `?perm=none`.
if (new URLSearchParams(window.location.search).get("perm") !== "none")
  identityProvider.seedPermissions({ kind: "web" }, ["managePermissions"]);
// Site Pages: the team's page (customers must not read it) and the customer portal's (they
// read it). `?portalPage=none` leaves the portal page out. window.__pages has their ids.
const teamPage = provider.seedRow(title("Site Pages"), {
  Title: "Project Dashboard",
  FileLeafRef: "ProjectDashboard.aspx",
});
const portalPage =
  new URLSearchParams(window.location.search).get("portalPage") === "none"
    ? null
    : provider.seedRow(title("Site Pages"), {
        Title: "Customer Portal",
        FileLeafRef: "CustomerPortal.aspx",
      });
Object.assign(window, { __pages: { team: teamPage, portal: portalPage } });
const sitePages = initSpeelDbContext(SitePagesContext, (b) =>
  b.useProvider(provider),
);

const identity = initSpeelIdentity(ctx, (b) =>
  b.useProvider(identityProvider).useSettings(createLocalUserSettingsStore()),
);
const customerById = async (id: number) => {
  const c = await ctx.customers.findAsync(id);
  if (!c) throw new Error(`No customer ${id}`);
  return c;
};
Object.assign(window, {
  __identityProvider: identityProvider,
  __identity: identity,
  // Customer access over the fixture, for tests: reports come back as plain data.
  __access: {
    check: async (id: number) =>
      checkCustomerAccessAsync(
        ctx,
        identity,
        sitePages,
        await customerById(id),
      ),
    setUp: async (id: number) =>
      setUpCustomerAccessAsync(
        ctx,
        identity,
        sitePages,
        await customerById(id),
      ),
    setUpAll: () => setUpAllAsync(ctx, identity, sitePages),
    sync: async (statusId: number) => {
      const status = await ctx.statuses.findAsync(statusId);
      const project = await ctx.projects.findAsync(status?.ProjectId ?? 0);
      return syncStatusPermissionsAsync(identity, status!, project!);
    },
  },
});

// `?fixture=no-identity` renders the app as the web part does when identity fails to start.
const withIdentity =
  new URLSearchParams(window.location.search).get("fixture") !== "no-identity";

// The web part element: the theme's tokens go on it, as `onThemeChanged` does.
const root = document.getElementById("root")!;
applyThemeTokens(root, getTheme());

// `?host=flex|grid|page&w=<px>` puts the app in a column of that width whose child is sized
// to its content unless the app says otherwise: a flex row's item, or a grid item that
// starts at its own width. How SharePoint's canvas can host a web part. `page` is the chain
// measured on a live modern page: the page content is a `flex: 0 1 auto` item of a row
// (sized to the widest thing inside it, up to the row), and the canvas section inside it is
// a float, which is sized the same way. Inside the column sits the web part's own chain: its
// element (as SPFx creates it, styled only by the web part) and ProjectDashboard's <section>
// (its module styles, mirrored here).
const search = new URLSearchParams(window.location.search);
const host = search.get("host");
let mount = root;
if (host === "flex" || host === "grid" || host === "page") {
  const column = document.createElement("div");
  column.id = "column";
  column.style.width = `${Number(search.get("w") ?? 1040)}px`;
  column.style.display = host === "grid" ? "grid" : "flex";
  if (host === "grid") column.style.justifyItems = "start";
  root.appendChild(column);
  let parent: HTMLElement = column;
  if (host === "page") {
    const content = document.createElement("div");
    content.style.flex = "0 1 auto";
    column.appendChild(content);
    const section = document.createElement("div");
    section.style.float = "left";
    content.appendChild(section);
    parent = section;
  }
  const webPart = document.createElement("div");
  webPart.id = "webpart";
  fillColumn(webPart); // as the web part's render() does
  parent.appendChild(webPart);
  mount = webPart;
}
const section: React.CSSProperties = {
  width: "100%",
  minWidth: 0,
  boxSizing: "border-box",
};

// `?fixture=admin` renders the Admin page's cards (Report Managers, Customer access) instead
// of the app.
const admin =
  new URLSearchParams(window.location.search).get("fixture") === "admin";

// `?customer=1`: Contoso's access is set up before the app renders, and it has a project in
// its folder — "Contoso portal site", id 5 (the folder row took 4) — whose last month's status is a draft (the
// team's alone). This month has none. window.__customer names the ids.
async function withCustomerProject(): Promise<void> {
  if (search.get("customer") !== "1") return;
  await setUpCustomerAccessAsync(
    ctx,
    identity,
    sitePages,
    await customerById(contoso),
  );
  const project = provider.seedRow(projects, {
    Title: "Contoso portal site",
    Status: "Active",
    Priority: "Medium",
    ProgramId: contosoProgram,
    CustomerId: contoso,
    DueDate: inDays(60),
    __folder: "/sites/dev/Projects/customer-1",
  });
  const M1 = addMonths(M, -1);
  const draft = provider.seedRow(statuses, {
    Title: statusTitle("Contoso portal site", M1),
    Month: M1,
    State: "Draft",
    PercentComplete: 10,
    ProjectId: project,
    __folder: "/sites/dev/ProjectStatuses/customer-1",
  });
  provider.seedRow(title("ProjectArtifacts"), {
    Title: "Contract",
    FileLeafRef: "contract.docx",
    FileDirRef: "/sites/dev/ProjectArtifacts/customer-1/Specs",
    FileRef: "/sites/dev/ProjectArtifacts/customer-1/Specs/contract.docx",
    ProjectId: project,
    __folder: "/sites/dev/ProjectArtifacts/customer-1/Specs",
  });
  const row = await ctx.statuses.findAsync(draft);
  const owner = await ctx.projects.findAsync(project);
  await syncStatusPermissionsAsync(identity, row!, owner!);
  Object.assign(window, { __customer: { project, draft } });
}
// `?portal=1`: the customer portal, read as a Contoso customer would read it. Contoso's access
// is set up, and its project "Contoso portal site" sits in its folders with three tasks, two
// milestones, a file in customer-1/Specs, and statuses Locked (M-3, Green), Submitted (M-2,
// Yellow) and Draft (M-1, Red) — plus, in lists a customer cannot read, a risk and a task
// comment. `?portal=draft` gives it only the draft. Fabrikam has a project in customer-2;
// the fixture's other projects are internal. The portal's context goes through `asCustomer`:
// internal-only lists refuse (window.__refused logs each attempt) and the customer-visible
// ones return only customer-1's rows. window.__ctx is that context; window.__portal the ids.
// `&as=team` reads as a team member instead (every list, nothing refused).
const portal = search.get("portal");
const refusedLog: string[] = [];
// `&as=team` opens the portal as a team member, who can read every list: no `asCustomer`.
const portalProvider =
  search.get("as") === "team"
    ? provider
    : asCustomer(provider, {
        folder: "customer-1",
        refused: [
          "Risks",
          "Mitigations",
          "TaskComments",
          "MonthlyReports",
          "ReportProjects",
        ],
        log: refusedLog,
      });
const portalCtx =
  portal === null
    ? null
    : initSpeelDbContext(ProjectDashboardContext, (b) =>
        b.useProvider(portalProvider),
      );
const portalIdentity =
  portalCtx === null
    ? null
    : initSpeelIdentity(portalCtx, (b) =>
        b
          .useProvider(identityProvider)
          .useSettings(createLocalUserSettingsStore()),
      );
if (portalCtx)
  Object.assign(window, { __ctx: portalCtx, __refused: refusedLog });

async function withPortalData(): Promise<void> {
  if (portal === null) return;
  await setUpCustomerAccessAsync(
    ctx,
    identity,
    sitePages,
    await customerById(contoso),
  );
  const at = (list: string, sub = "") => `/sites/dev/${list}/customer-1${sub}`;
  provider.seedItemFields(programs, contosoProgram, {
    __folder: at("Programs"),
  });
  const project = provider.seedRow(projects, {
    Title: "Contoso portal site",
    Objective: "A self-service portal for Contoso's staff",
    Status: "Active",
    Priority: "High",
    ProgramId: contosoProgram,
    CustomerId: contoso,
    OwnerId: 7,
    DueDate: inDays(60),
    // The team's own figures: the portal never shows them.
    Budget: 250000,
    RepoUrl: { Url: "https://example.com/contoso-portal", Description: "Repo" },
    IsPublic: false,
    __folder: at("Projects"),
  });
  const task = (row: Record<string, unknown>) =>
    provider.seedRow(tasks, {
      ProjectId: project,
      __folder: at("Tasks"),
      ...row,
    });
  task({ Title: "Write the brief", Status: "Done" });
  const build = task({
    Title: "Build the portal",
    Status: "In Progress",
    AssignedToId: 7,
    DueDate: inDays(20),
    Details: "<p>Pages, navigation and search</p>",
    EstimateHours: 40,
    IsBillable: true,
    Cost: 4000,
  });
  task({ Title: "Approve the design", Status: "To Do", DueDate: inDays(9) });
  provider.seedRow(milestones, {
    Title: "Portal design approved",
    Status: "Complete",
    PlannedDate: inDays(-20),
    ActualDate: inDays(-19),
    Significant: true,
    ProjectId: project,
    __folder: at("Milestones"),
  });
  provider.seedRow(milestones, {
    Title: "Portal live",
    Status: "Planned",
    PlannedDate: inDays(40),
    Significant: true,
    ProjectId: project,
    __folder: at("Milestones"),
  });
  provider.seedRow(title("ProjectArtifacts"), {
    Title: "Portal specification",
    FileLeafRef: "portal-spec.docx",
    FileDirRef: at("ProjectArtifacts", "/Specs"),
    FileRef: at("ProjectArtifacts", "/Specs/portal-spec.docx"),
    ProjectId: project,
    __folder: at("ProjectArtifacts", "/Specs"),
  });
  // Internal records about the customer's project: a customer can read neither list.
  provider.seedRow(risks, {
    Title: "Contoso sign-off slips",
    Likelihood: "Medium",
    Impact: "High",
    IsOpen: true,
    ProjectId: project,
  });
  provider.seedRow(title("TaskComments"), {
    Body: "Internal: chase Contoso for content",
    TaskId: build,
    AuthorId: 7,
    Created: inDays(-1),
  });
  const portalStatus = (month: string, row: Record<string, unknown>) =>
    provider.seedRow(statuses, {
      Title: statusTitle("Contoso portal site", month),
      Month: month,
      ProjectId: project,
      __folder: at("ProjectStatuses"),
      ...row,
    });
  const draft = portalStatus(addMonths(M, -1), {
    State: "Draft",
    Rag: "Red",
    PercentComplete: 40,
    KeyUpdate: "Draft: not for the customer yet",
  });
  if (portal !== "draft") {
    portalStatus(addMonths(M, -2), {
      State: "Submitted",
      Rag: "Yellow",
      PercentComplete: 30,
      KeyUpdate: "Build under way",
    });
    portalStatus(addMonths(M, -3), {
      State: "Locked",
      Rag: "Green",
      PercentComplete: 10,
      KeyUpdate: "Design approved",
    });
  }
  const row = await ctx.statuses.findAsync(draft);
  const owner = await ctx.projects.findAsync(project);
  await syncStatusPermissionsAsync(identity, row!, owner!);
  // Fabrikam's project, in Fabrikam's folder: never the Contoso customer's.
  provider.seedRow(projects, {
    Title: "Fabrikam rollout plan",
    Status: "Active",
    Priority: "Medium",
    CustomerId: fabrikam,
    DueDate: inDays(30),
    __folder: "/sites/dev/Projects/customer-2",
  });
  Object.assign(window, { __portal: { project, draft } });
}

// The demo seed's customer part (Admin's window.pd.seed), over the fixture.
Object.assign(window, {
  __seedCustomers: () => seedCustomerProjectsAsync(ctx, identity),
});

const render = (): void =>
  ReactDOM.render(
    portalCtx ? (
      <section style={section}>
        <CustomerPortalApp ctx={portalCtx} identity={portalIdentity!} />
      </section>
    ) : admin ? (
      <SpeelUIProvider ui={fluentV8Adapter}>
        <ReportManagersSetup identity={identity} />
        <CustomerAccessSetup
          ctx={ctx}
          identity={identity}
          sitePages={sitePages}
        />
        <SpeelProvider db={ctx} ui={fluentV8Adapter}>
          <ProgramsSetup />
        </SpeelProvider>
      </SpeelUIProvider>
    ) : (
      withShowcase(
        <section style={section}>
          {withIdentity ? (
            <TrackerApp ctx={ctx} identity={identity} />
          ) : (
            <TrackerApp ctx={ctx} />
          )}
        </section>,
      )
    ),
    mount,
    () => {
      document.body.dataset["ready"] = "1";
    },
  );
void withCustomerProject().then(withPortalData).then(render);
