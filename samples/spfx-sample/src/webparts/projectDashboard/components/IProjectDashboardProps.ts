export interface IProjectDashboardProps {
  isDarkTheme: boolean;
  speelCtx?: import("../../../speel/ProjectDashboardContext").ProjectDashboardContext;
  identity?: import("@speel/identity").SpeelIdentity;
  /** Why the app could not start, when it could not. */
  initError?: string;
  peopleSearch?: import("@speel/react").PeopleSearch;
}
