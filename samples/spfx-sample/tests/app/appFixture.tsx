// Bundled by tests/app/harness.ts and loaded at http://app.test/. The real tracker app over
// in-memory providers: core's FakeStorageProvider for the lists, identity's
// FakeIdentityProvider for the directory, and settings kept in localStorage.
import * as React from "react";
import * as ReactDOM from "react-dom";
import { createTheme, loadTheme } from "@fluentui/react";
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

loadTheme(
  createTheme({
    defaultFontStyle: { fontFamily: "'Liberation Sans', Arial, sans-serif" },
  }),
);

const day = 24 * 60 * 60 * 1000;
// The fake provider stores TYPED records, so a date column holds a Date.
const inDays = (n: number): Date => new Date(Date.now() + n * day);

/** The fake, plus switches a test flips to make every write of one kind fail as a network
 *  error would. */
class FlakyProvider extends FakeStorageProvider {
  failDeletes = false;
  failUpdates = false;
  failInserts = false;
  override executeBatchAsync(
    ...args: Parameters<FakeStorageProvider["executeBatchAsync"]>
  ): ReturnType<FakeStorageProvider["executeBatchAsync"]> {
    const [ops] = args;
    const failing = (kind: string): boolean =>
      ops.some((op) => op.kind === kind);
    if (
      (this.failDeletes && failing("delete")) ||
      (this.failUpdates && failing("update")) ||
      (this.failInserts && failing("insert"))
    )
      return Promise.reject(new Error("Simulated network failure"));
    return super.executeBatchAsync(...args);
  }
}

const provider = new FlakyProvider();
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
  DueDate: inDays(30),
});
const vendor = provider.seedRow(projects, {
  ...base,
  Title: "Vendor audit",
  Status: "Active",
  DueDate: inDays(-3),
});
provider.seedRow(projects, {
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

ReactDOM.render(
  withShowcase(
    withIdentity ? (
      <TrackerApp ctx={ctx} identity={identity} />
    ) : (
      <TrackerApp ctx={ctx} />
    ),
  ),
  document.getElementById("root"),
  () => {
    document.body.dataset["ready"] = "1";
  },
);
