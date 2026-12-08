import * as React from "react";
import { useSpeelUI } from "@speel/react";
import { SCREENS } from "./screens";
import { useAppRoute } from "./useAppRoute";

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
                  onClick={() =>
                    navigate({
                      view: s.view,
                      project: undefined,
                      tab: undefined,
                    })
                  }
                />
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <main>
        <current.Component />
      </main>
    </>
  );
};
