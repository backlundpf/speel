import * as React from "react";
import { useUrlState, urlNumber, urlString } from "@speel/react";
import { parseRoute, type AppRoute } from "./route";

// Changing screen or opening a project is a place the user can go Back from: those push a
// history entry. Switching a project's section replaces.
const NAVIGATING = {
  view: urlString({ history: "push" }),
  project: urlNumber({ history: "push" }),
  tab: urlString(),
  // A project section's own settings (the task layout, the risks shown): they belong to the
  // place they were set in, so going to another screen or project leaves them behind.
  tasks: urlString(),
  risks: urlString(),
  // The Reports screen's month: chosen there, left behind on leaving it.
  month: urlString(),
};
// The same parameters, every one replacing: how the app corrects a URL it was handed (a
// project that does not exist) without leaving the bad link one Back step away.
const CORRECTING = {
  view: urlString(),
  project: urlNumber(),
  tab: urlString(),
  tasks: urlString(),
  risks: urlString(),
  month: urlString(),
};

export type Navigate = (
  next: Partial<AppRoute>,
  opts?: { replace?: boolean },
) => void;

/**
 * The app's place, read from and written to the URL (`?view=&project=&tab=`), so a link
 * reproduces it and Back returns to the previous place. `{ replace: true }` rewrites the
 * current entry instead of adding one.
 */
export function useAppRoute(): [AppRoute, Navigate] {
  const [raw, setNavigating] = useUrlState(NAVIGATING);
  // `useUrlState` pushes whenever any key in a change pushes, so replacing needs a second
  // view of the same parameters whose codecs never do.
  const [, setCorrecting] = useUrlState(CORRECTING);
  const route = parseRoute(raw);
  const navigate = React.useCallback<Navigate>(
    (next, opts) => {
      const out: Partial<typeof raw> = {};
      if ("view" in next)
        out.view = next.view === "projects" ? null : (next.view ?? null);
      if ("project" in next) out.project = next.project ?? null;
      if ("tab" in next)
        out.tab = next.tab === "overview" ? null : (next.tab ?? null);
      // A different screen or project: its sections start from their defaults.
      if (
        ("view" in next && (next.view ?? "projects") !== route.view) ||
        ("project" in next && next.project !== route.project)
      ) {
        out.tasks = null;
        out.risks = null;
        out.month = null;
      }
      (opts?.replace ? setCorrecting : setNavigating)(out);
    },
    [setNavigating, setCorrecting, route.view, route.project],
  );
  return [route, navigate];
}
