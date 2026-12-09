import * as React from "react";
import * as ReactDom from "react-dom";
import { Version } from "@microsoft/sp-core-library";
import { type IPropertyPaneConfiguration } from "@microsoft/sp-property-pane";
import { BaseClientSideWebPart } from "@microsoft/sp-webpart-base";
import { IReadonlyTheme } from "@microsoft/sp-component-base";

import ProjectDashboard from "./components/ProjectDashboard";
import { IProjectDashboardProps } from "./components/IProjectDashboardProps";
import { initSpeelDbContext, IndexedDbCacheProvider } from "@speel/core";
import { initSpeelIdentity, type SpeelIdentity } from "@speel/identity";
import { useSharePointIdentity } from "@speel/pnpjs";
import { ProjectDashboardContext } from "../../speel/ProjectDashboardContext";
import { makeGraphPeopleSearch } from "../../speel/graphPeopleSearch";
import { applyThemeTokens } from "../../app/shared/tokens";
import { fillColumn } from "../../app/shared/frame";
// The showcase layer (feature map + skin picker, off unless ?showcase=1). The app never
// imports it; delete src/showcase and this import + the withShowcase() call to remove it.
import { withShowcase } from "../../showcase";

export default class ProjectDashboardWebPart extends BaseClientSideWebPart<
  Record<string, never>
> {
  private _isDarkTheme: boolean = false;
  private _speelCtx?: ProjectDashboardContext;
  private _identity?: SpeelIdentity;
  private _initError?: string;

  public render(): void {
    const element: React.ReactElement<IProjectDashboardProps> =
      React.createElement(ProjectDashboard, {
        isDarkTheme: this._isDarkTheme,
        speelCtx: this._speelCtx,
        identity: this._identity,
        initError: this._initError,
        peopleSearch: this._speelCtx
          ? makeGraphPeopleSearch(this.context)
          : undefined,
      });
    // The element SPFx gives the web part sits in SharePoint's canvas, which may size it to
    // its content: make it fill the column (the app's root fills it in turn).
    fillColumn(this.domElement);
    ReactDom.render(withShowcase(element), this.domElement);
  }

  protected onInit(): Promise<void> {
    this._initSpeel();
    return Promise.resolve();
  }

  // The tracker's data context and identity. Migrations and the console helpers live in
  // the Admin web part. Failures are caught so a broken model or list shape doesn't take
  // down the web part: the page says the app could not start instead.
  private _initSpeel(): void {
    try {
      this._speelCtx = initSpeelDbContext(ProjectDashboardContext, (b) =>
        b
          .useSharePoint(this.context)
          .useCaching(
            new IndexedDbCacheProvider({ dbName: "speel-project-dashboard" }),
          ),
      );
    } catch (err) {
      console.error("[speel] init failed:", err);
      this._initError = err instanceof Error ? err.message : String(err);
      return;
    }
    try {
      // Identity is a sibling of the data context: the current user, groups, permissions,
      // and the settings store table views save into. Without it the app still runs, with
      // views kept in this browser.
      this._identity = initSpeelIdentity(this._speelCtx, (b) =>
        b.useProvider(useSharePointIdentity(this.context)),
      );
    } catch (err) {
      console.error("[speel] identity init failed:", err);
    }
  }

  protected onThemeChanged(currentTheme: IReadonlyTheme | undefined): void {
    if (!currentTheme) return;
    this._isDarkTheme = !!currentTheme.isInverted;
    // The app's colour tokens (--card, --border, --primary, …) from this section's theme:
    // a themed or inverted section re-colours the app with it.
    applyThemeTokens(this.domElement, currentTheme);
  }

  protected onDispose(): void {
    this._speelCtx?.dispose();
    this._speelCtx = undefined;
    this._identity = undefined;
    ReactDom.unmountComponentAtNode(this.domElement);
  }

  protected get dataVersion(): Version {
    return Version.parse("1.0");
  }

  protected getPropertyPaneConfiguration(): IPropertyPaneConfiguration {
    return { pages: [] };
  }
}
