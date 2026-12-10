import type * as React from "react";
import type { View } from "./route";
import { ProjectsScreen } from "./projects/ProjectsScreen";
import { RisksScreen } from "./risks/RisksScreen";
import { ReportsScreen } from "./reports/ReportsScreen";

/** The app's screens in navigation order. */
export const SCREENS: readonly {
  view: View;
  label: string;
  Component: React.FC;
}[] = [
  { view: "projects", label: "Projects", Component: ProjectsScreen },
  { view: "risks", label: "Risks", Component: RisksScreen },
  { view: "reports", label: "Reports", Component: ReportsScreen },
];
