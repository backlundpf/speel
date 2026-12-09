import * as React from "react";
import { useSpeelUI } from "@speel/react";
import { SCREENS } from "./screens";
import { useAppRoute } from "./useAppRoute";
import type { View } from "./route";

const header: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  flexWrap: "wrap",
  gap: 24,
  paddingBottom: 12,
  marginBottom: 16,
  borderBottom: "1px solid rgba(0, 0, 0, 0.12)",
};
const navList: React.CSSProperties = {
  display: "flex",
  gap: 4,
  listStyle: "none",
  margin: 0,
  padding: 0,
};

/** The app's frame: its name, the navigation between screens, and the current screen. */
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
      <header style={header}>
        <span style={{ fontSize: 20, fontWeight: 600 }}>Project Tracker</span>
        <nav aria-label="Main" data-feature="app.navigation">
          <ul style={navList}>
            {SCREENS.map((s) => (
              <li key={s.view}>
                <ui.Button
                  text={s.label}
                  appearance={s.view === current.view ? "primary" : "subtle"}
                  {...(s.view === current.view
                    ? { ariaCurrent: "page" as const }
                    : {})}
                  onClick={() => go(s.view)}
                />
              </li>
            ))}
          </ul>
        </nav>
      </header>
      {/* Not <main>: the SharePoint page around the web part already has one. */}
      <div>
        <current.Component />
      </div>
    </>
  );
};
