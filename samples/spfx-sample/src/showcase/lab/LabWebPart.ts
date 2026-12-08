import * as React from "react";
import * as ReactDom from "react-dom";
import { Version } from "@microsoft/sp-core-library";
import { type IPropertyPaneConfiguration } from "@microsoft/sp-property-pane";
import { BaseClientSideWebPart } from "@microsoft/sp-webpart-base";
import { initSpeelDbContext, IndexedDbCacheProvider } from "@speel/core";
import "@speel/pnpjs";
import { ProjectDashboardContext } from "../../speel/ProjectDashboardContext";
import { makeGraphPeopleSearch } from "../../speel/graphPeopleSearch";
import { LabPage } from "./LabPage";

/** The Lab web part: speel's demo and regression panels, outside the tracker app. */
export default class LabWebPart extends BaseClientSideWebPart<
  Record<string, never>
> {
  private _speelCtx?: ProjectDashboardContext;

  public render(): void {
    const element: React.ReactElement = this._speelCtx
      ? React.createElement(LabPage, {
          ctx: this._speelCtx,
          peopleSearch: makeGraphPeopleSearch(this.context),
        })
      : React.createElement("p", null, "Connecting to SharePoint…");
    ReactDom.render(element, this.domElement);
  }

  protected onInit(): Promise<void> {
    // Failures are caught so a broken model or list shape doesn't take down the page.
    try {
      this._speelCtx = initSpeelDbContext(ProjectDashboardContext, (b) =>
        b
          .useSharePoint(this.context)
          .useCaching(new IndexedDbCacheProvider({ dbName: "speel-lab" })),
      );
    } catch (err) {
      console.error("[speel] init failed:", err);
    }
    return Promise.resolve();
  }

  protected onDispose(): void {
    this._speelCtx?.dispose();
    this._speelCtx = undefined;
    ReactDom.unmountComponentAtNode(this.domElement);
  }

  protected get dataVersion(): Version {
    return Version.parse("1.0");
  }

  protected getPropertyPaneConfiguration(): IPropertyPaneConfiguration {
    return { pages: [] };
  }
}
