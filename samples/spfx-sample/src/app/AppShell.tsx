import * as React from "react";
import { useSpeelUI } from "@speel/react";
import { SCREENS } from "./screens";
import { useAppRoute } from "./useAppRoute";
import type { View } from "./route";

/** The app's frame: its name, the navigation between screens (once there are two), and the
 *  current screen. */
export const AppShell: React.FC = () => {
  const ui = useSpeelUI();
  const [route, navigate] = useAppRoute();
  const current = SCREENS.find((s) => s.view === route.view) ?? SCREENS[0]!;

  // A `project` param that cannot name a project (`abc`, `0`, `1.5`) reads as none; drop it
  // from the address bar too, so a copied link never carries it on.
  React.useEffect(() => {
    if (
      route.project === undefined &&
      new URLSearchParams(window.location.search).has("project")
    )
      navigate({ project: undefined, tab: undefined }, { replace: true });
  }, [route.project, navigate]);

  const go = (view: View): void => {
    // The screen already open, with nothing selected: a no-op, not another Back step.
    if (
      view === current.view &&
      route.project === undefined &&
      route.tab === undefined
    )
      return;
    navigate({ view, project: undefined, tab: undefined });
  };
  return (
    <>
      <header className="pt-header" data-feature="app.navigation">
        <h2 className="pt-app-name">Project Tracker</h2>
        {/* One screen needs no navigation. Where-am-I reads as an underline tab. */}
        {SCREENS.length > 1 && (
          <nav aria-label="Main">
            <ul className="pt-nav">
              {SCREENS.map((s) => (
                <li
                  key={s.view}
                  className="pt-nav-item"
                  data-current={s.view === current.view || undefined}
                >
                  <ui.Button
                    text={s.label}
                    appearance="subtle"
                    {...(s.view === current.view
                      ? { ariaCurrent: "page" as const }
                      : {})}
                    onClick={() => go(s.view)}
                  />
                </li>
              ))}
            </ul>
          </nav>
        )}
      </header>
      {/* Not <main>: the SharePoint page around the web part already has one. */}
      <div>
        <current.Component />
      </div>
    </>
  );
};
