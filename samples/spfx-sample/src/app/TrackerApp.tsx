import * as React from "react";
import { SpeelProvider, type PeopleSearch } from "@speel/react";
import type { SpeelIdentity } from "@speel/identity";
import type { ProjectDashboardContext } from "../speel/ProjectDashboardContext";
import { useAppHost } from "./host";
import { AppShell } from "./AppShell";

export interface TrackerAppProps {
  ctx: ProjectDashboardContext;
  /** Optional: without it the app still works, keeping table views in this browser. */
  identity?: SpeelIdentity;
  peopleSearch?: PeopleSearch;
}

/** A stable key per adapter object, so the provider remounts exactly when the skin changes. */
const adapterKeys = new WeakMap<object, number>();
let nextKey = 0;
const keyOf = (adapter: object): number => {
  let key = adapterKeys.get(adapter);
  if (key === undefined) adapterKeys.set(adapter, (key = ++nextKey));
  return key;
};

/** The project tracker: speel's providers around the app shell, in the host's skin. */
export const TrackerApp: React.FC<TrackerAppProps> = ({
  ctx,
  identity,
  peopleSearch,
}) => {
  const { ui, className } = useAppHost();
  const tree = (
    <SpeelProvider
      // A different adapter is a different set of component types, so a skin change
      // remounts; keying on it makes that explicit and drops any open surface.
      key={keyOf(ui)}
      db={ctx}
      ui={ui}
      {...(identity ? { identity } : {})}
      {...(peopleSearch ? { peopleSearch } : {})}
    >
      <AppShell />
    </SpeelProvider>
  );
  return className ? <div className={className}>{tree}</div> : tree;
};
