import * as React from "react";
import { useUrlState, urlNumber, urlString } from "@speel/react";
import { parseRoute, type AppRoute } from "./route";

/**
 * The app's place, read from and written to the URL (`?view=&project=&tab=`), so a link
 * reproduces it and Back returns to the previous screen. Changing screen pushes a history
 * entry; opening a project or tab within a screen replaces.
 */
export function useAppRoute(): [AppRoute, (next: Partial<AppRoute>) => void] {
  const [raw, setRaw] = useUrlState({
    view: urlString({ history: "push" }),
    project: urlNumber(),
    tab: urlString(),
  });
  const route = parseRoute(raw);
  const navigate = React.useCallback(
    (next: Partial<AppRoute>) => {
      const out: Partial<typeof raw> = {};
      if ("view" in next)
        out.view = next.view === "projects" ? null : (next.view ?? null);
      if ("project" in next) out.project = next.project ?? null;
      if ("tab" in next) out.tab = next.tab ?? null;
      setRaw(out);
    },
    [setRaw],
  );
  return [route, navigate];
}
