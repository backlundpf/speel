export interface IProjectDashboardProps {
  isDarkTheme: boolean;
  speelCtx?: import("../../../speel/ProjectDashboardContext").ProjectDashboardContext;
  identity?: import("@speel/identity").SpeelIdentity;
  peopleSearch?: import("@speel/react").PeopleSearch;
}
