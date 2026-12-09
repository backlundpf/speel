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

/** The fake, plus a switch a test flips to make every delete fail as a network error would. */
class FlakyProvider extends FakeStorageProvider {
  failDeletes = false;
  override executeBatchAsync(
    ...args: Parameters<FakeStorageProvider["executeBatchAsync"]>
  ): ReturnType<FakeStorageProvider["executeBatchAsync"]> {
    const [ops] = args;
    if (this.failDeletes && ops.some((op) => op.kind === "delete"))
      return Promise.reject(new Error("Simulated network failure"));
    return super.executeBatchAsync(...args);
  }
}

const provider = new FlakyProvider();
const projects = { kind: "title", value: "Projects" } as const;
const programs = { kind: "title", value: "Programs" } as const;
const programId = provider.seedRow(programs, { Title: "Northwind rollout" });
const base = { Priority: "Medium", ProgramId: programId };
provider.seedRow(projects, {
  ...base,
  Title: "Intranet refresh",
  Status: "Active",
  DueDate: inDays(30),
});
provider.seedRow(projects, {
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
