import * as React from "react";
import * as ReactDom from "react-dom";
import { Version } from "@microsoft/sp-core-library";
import { type IPropertyPaneConfiguration } from "@microsoft/sp-property-pane";
import { BaseClientSideWebPart } from "@microsoft/sp-webpart-base";
import { IReadonlyTheme } from "@microsoft/sp-component-base";

import { initSpeelDbContext } from "@speel/core";
import { initSpeelIdentity, type SpeelIdentity } from "@speel/identity";
import { useSharePointIdentity } from "@speel/pnpjs";
import { ProjectDashboardContext } from "../../speel/ProjectDashboardContext";
import { makeGraphPeopleSearch } from "../../speel/graphPeopleSearch";
import { applyThemeTokens } from "../../app/shared/tokens";
import { fillColumn } from "../../app/shared/frame";
import { CustomerPortalApp } from "../../portal/CustomerPortalApp";

/** The web part's root fills its column: never sized to its content. */
const section: React.CSSProperties = {
  width: "100%",
  minWidth: 0,
  boxSizing: "border-box",
  color: "var(--foreground)",
};

/**
 * The customer portal: a customer's projects, read-only, in Fluent. The same model as the
 * tracker, without the browser cache (its change-feed sync is not proven for a user who can
 * read only some folders) and without the showcase layer.
 */
export default class CustomerPortalWebPart extends BaseClientSideWebPart<
  Record<string, never>
> {
  private _speelCtx?: ProjectDashboardContext;
  private _identity?: SpeelIdentity;
  private _initError?: string;

  public render(): void {
    const ctx = this._speelCtx;
    const element = React.createElement(
      "section",
      { style: section },
      ctx
        ? React.createElement(CustomerPortalApp, {
            ctx,
            ...(this._identity ? { identity: this._identity } : {}),
            peopleSearch: makeGraphPeopleSearch(this.context),
          })
        : React.createElement(
            "p",
            this._initError ? { role: "alert" } : {},
            this._initError
              ? `Customer Portal could not start: ${this._initError}`
              : "Connecting to SharePoint…",
          ),
    );
    // The element SPFx gives the web part sits in SharePoint's canvas, which may size it to
    // its content: make it fill the column (the app's root fills it in turn).
    fillColumn(this.domElement);
    ReactDom.render(element, this.domElement);
  }

  protected onInit(): Promise<void> {
    try {
      this._speelCtx = initSpeelDbContext(ProjectDashboardContext, (b) =>
        b.useSharePoint(this.context),
      );
    } catch (err) {
      console.error("[speel] init failed:", err);
      this._initError = err instanceof Error ? err.message : String(err);
      return Promise.resolve();
    }
    try {
      // Identity: the current user and the settings store the portal's table views save into.
      // Without it the portal still runs, with views kept in this browser.
      this._identity = initSpeelIdentity(this._speelCtx, (b) =>
        b.useProvider(useSharePointIdentity(this.context)),
      );
    } catch (err) {
      console.error("[speel] identity init failed:", err);
    }
    return Promise.resolve();
  }

  protected onThemeChanged(currentTheme: IReadonlyTheme | undefined): void {
    if (!currentTheme) return;
    // The app's colour tokens from this section's theme.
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
