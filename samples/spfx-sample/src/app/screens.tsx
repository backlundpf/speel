import type * as React from "react";
import type { View } from "./route";
import { ProjectsScreen } from "./projects/ProjectsScreen";

/** The app's screens in navigation order. */
export const SCREENS: readonly {
  view: View;
  label: string;
  Component: React.FC;
}[] = [{ view: "projects", label: "Projects", Component: ProjectsScreen }];
