import * as React from "react";
import { useUrlState, urlNumber, urlString } from "@speel/react";
import { misplaced, parsePortalRoute, type PortalRoute } from "./route";

// The team app's parameter names, so a project link reads the same in both web parts. Opening
// a project is a place to go Back from (push); switching its section replaces.
const NAVIGATING = {
  view: urlString(),
  project: urlNumber({ history: "push" }),
  tab: urlString(),
  // The Tasks section's layout: it belongs to the project it was set in.
  tasks: urlString(),
};
// The same parameters, every one replacing: how the portal corrects a URL it was handed.
const CORRECTING = {
  view: urlString(),
  project: urlNumber(),
  tab: urlString(),
  tasks: urlString(),
};

export type PortalNavigate = (
  next: Partial<PortalRoute>,
  opts?: { replace?: boolean },
) => void;

/**
 * The portal's place, read from and written to the URL (`?project=&tab=`). A URL naming a
 * place the portal does not have (another screen, a team-only section) opens the projects
 * list, and the address bar is corrected without a Back step.
 */
export function usePortalRoute(): [PortalRoute, PortalNavigate] {
  const [raw, setNavigating] = useUrlState(NAVIGATING);
  const [, setCorrecting] = useUrlState(CORRECTING);
  const route = parsePortalRoute(raw);
  const wrong = misplaced(raw, route);
  React.useEffect(() => {
    if (wrong)
      setCorrecting({ view: null, project: null, tab: null, tasks: null });
  }, [wrong, setCorrecting]);
  const navigate = React.useCallback<PortalNavigate>(
    (next, opts) => {
      const out: Partial<typeof raw> = {};
      if ("project" in next) out.project = next.project ?? null;
      if ("tab" in next)
        out.tab = next.tab === "overview" ? null : (next.tab ?? null);
      // Another project: its sections start from their defaults.
      if ("project" in next && next.project !== route.project) out.tasks = null;
      (opts?.replace ? setCorrecting : setNavigating)(out);
    },
    [setNavigating, setCorrecting, route.project],
  );
  return [route, navigate];
}
