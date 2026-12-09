import * as React from "react";
import styles from "./ProjectDashboard.module.scss";
import type { IProjectDashboardProps } from "./IProjectDashboardProps";
import { FluentWrapper } from "./FluentWrapper";
import { TrackerApp } from "../../../app/TrackerApp";

/** The web part's root: the tracker app once speel is connected. */
export default class ProjectDashboard extends React.Component<IProjectDashboardProps> {
  public render(): React.ReactElement<IProjectDashboardProps> {
    const { isDarkTheme, speelCtx, identity, initError, peopleSearch } =
      this.props;
    return (
      <section className={styles.projectDashboard}>
        {speelCtx ? (
          <FluentWrapper isDark={isDarkTheme}>
            <TrackerApp
              ctx={speelCtx}
              {...(identity ? { identity } : {})}
              {...(peopleSearch ? { peopleSearch } : {})}
            />
          </FluentWrapper>
        ) : initError ? (
          <p role="alert">Project Tracker could not start: {initError}</p>
        ) : (
          <p>Connecting to SharePoint…</p>
        )}
      </section>
    );
  }
}
