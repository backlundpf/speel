import * as React from "react";
import * as ReactDom from "react-dom";
import { Version } from "@microsoft/sp-core-library";
import { type IPropertyPaneConfiguration } from "@microsoft/sp-property-pane";
import { BaseClientSideWebPart } from "@microsoft/sp-webpart-base";

import { initSpeelDbContext } from "@speel/core";
import { initSpeelIdentity, type SpeelIdentity } from "@speel/identity";
import { useSharePointIdentity } from "@speel/pnpjs";
import type { Migrator } from "@speel/migrations";
import { ProjectDashboardContext } from "../../speel/ProjectDashboardContext";
import { buildActions, exposeOnWindow } from "./speel/actions";
import { buildMigrator, buildMigrations } from "./speel/migrations";
import { buildSeed } from "./speel/seed";
import { buildConformance } from "./speel/conformance";
import { AdminDashboard } from "./components/AdminDashboard";
import { ensureReportManagersAsync } from "../../app/reports/reportManagers";
import { SitePagesContext } from "../../app/access/SitePagesContext";
import { buildCustomerAccess } from "./speel/customerAccess";

export default class AdminDashboardWebPart extends BaseClientSideWebPart<
  Record<string, never>
> {
  private _speelCtx?: ProjectDashboardContext;
  private _migrator?: Migrator;
  private _identity?: SpeelIdentity;
  private _sitePages?: SitePagesContext;

  public render(): void {
    ReactDom.render(
      React.createElement(AdminDashboard, {
        migrator: this._migrator,
        identity: this._identity,
        ctx: this._speelCtx,
        sitePages: this._sitePages,
      }),
      this.domElement,
    );
  }

  protected onInit(): Promise<void> {
    this._initSpeel();
    return Promise.resolve();
  }

  // Schema migrations UI + the demo console helpers (window.pd actions / seed /
  // migrations). Failures are caught so a broken model doesn't take the web part
  // down — the React tree still renders.
  private _initSpeel(): void {
    try {
      const ctx = initSpeelDbContext(ProjectDashboardContext, (b) =>
        b.useSharePoint(this.context),
      );
      // Identity is a sibling of the data context: permission writes stage on its
      // queue and flush through identity.saveChangesAsync().
      const identity = initSpeelIdentity(ctx, (b) =>
        b.useProvider(useSharePointIdentity(this.context)),
      );
      this._identity = identity;
      // Site Pages, for the app page customers need Read on (never migrated: SharePoint's).
      const sitePages = initSpeelDbContext(SitePagesContext, (b) =>
        b.useSharePoint(this.context),
      );
      this._sitePages = sitePages;
      const actions = buildActions(ctx, identity);
      exposeOnWindow(ctx, actions);
      const migrator = buildMigrator(ctx, this.context);
      this._migrator = migrator;
      if (typeof window !== "undefined" && window.pd) {
        window.pd.migrations = buildMigrations(migrator);
        window.pd.seed = buildSeed(ctx, identity);
        window.pd.conformance = buildConformance(
          ctx,
          this.context.pageContext.web.absoluteUrl,
        );
        window.pd.reportManagers = () => ensureReportManagersAsync(identity);
        window.pd.customerAccess = buildCustomerAccess(
          ctx,
          identity,
          sitePages,
        );
        console.log(
          "  window.pd.migrations  — status() | up() | to(id)  (schema provisioning)",
        );
        console.log(
          "  window.pd.seed()      — create demo Programs / Tags / Projects, with tasks and milestones (people from the Members group)",
        );
        console.log(
          "  window.pd.conformance.run() — provider conformance suite, live",
        );
        console.log(
          "  window.pd.reportManagers() — ensure the Report Managers group, with you in it",
        );
        console.log(
          "  window.pd.customerAccess — check() | setUpAll() | setUp(id) | sync(statusId) | probe(resource, login)",
        );
      }
      this._speelCtx = ctx;
      void actions.runAll();
    } catch (err) {
      console.error("[speel] admin init failed:", err);
    }
  }

  protected onDispose(): void {
    this._speelCtx?.dispose();
    this._speelCtx = undefined;
    this._sitePages?.dispose();
    this._sitePages = undefined;
    if (typeof window !== "undefined") {
      delete window.pd;
    }
    ReactDom.unmountComponentAtNode(this.domElement);
  }

  protected get dataVersion(): Version {
    return Version.parse("1.0");
  }

  protected getPropertyPaneConfiguration(): IPropertyPaneConfiguration {
    return { pages: [] };
  }
}
