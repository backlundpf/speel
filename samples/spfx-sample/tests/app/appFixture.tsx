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

const provider = new FakeStorageProvider();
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

ReactDOM.render(
  withShowcase(<TrackerApp ctx={ctx} identity={identity} />),
  document.getElementById("root"),
  () => {
    document.body.dataset["ready"] = "1";
  },
);
