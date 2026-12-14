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
} from "@speel/identity";
import { FakeIdentityProvider } from "@speel/identity/testing";
import { ProjectDashboardContext } from "@/speel/ProjectDashboardContext";
import { TrackerApp } from "@/app/TrackerApp";
import { withShowcase } from "@/showcase";
import { applyThemeTokens } from "@/app/shared/tokens";
import { fillColumn } from "@/app/shared/frame";
import { addMonths, monthKey } from "@/app/status/months";
import { statusTitle } from "@/app/status/statusRules";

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
    for (const op of ops)
      if (op.kind === "delete" && op.list.value === this.failDeletesIn)
        this.failOn(op.clientToken, {
          status: 423,
          body: { error: { message: "The file is locked for editing." } },
        });
    const failing = (kind: string): boolean =>
      ops.some((op) => op.kind === kind);
    if (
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

const ctx = initSpeelDbContext(ProjectDashboardContext, (b) =>
  b.useProvider(provider),
);
// Handles for tests: flip `provider.failDeletes`, inspect the context's pending changes.
Object.assign(window, { __provider: provider, __ctx: ctx });

const identityProvider = new FakeIdentityProvider();
identityProvider.seedUser({
  Id: 7,
  Title: "Avery Park",
  LoginName: "i:0#.f|membership|avery@contoso.com",
  Email: "avery@contoso.com",
});
const identity = initSpeelIdentity(ctx, (b) =>
  b.useProvider(identityProvider).useSettings(createLocalUserSettingsStore()),
);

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

ReactDOM.render(
  withShowcase(
    <section style={section}>
      {withIdentity ? (
        <TrackerApp ctx={ctx} identity={identity} />
      ) : (
        <TrackerApp ctx={ctx} />
      )}
    </section>,
  ),
  mount,
  () => {
    document.body.dataset["ready"] = "1";
  },
);
