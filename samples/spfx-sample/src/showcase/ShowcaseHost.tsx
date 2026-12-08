import * as React from "react";
import { useUrlState, urlString } from "@speel/react";
import { AppHost, type AppHostValue } from "../app/host";
import { SKINS, isSkin, type Skin } from "./skins";
import { Overlay } from "./Overlay";

/** The shortcut that turns the showcase on and off. */
const isToggleKey = (e: KeyboardEvent): boolean =>
  e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey && e.key === "F2";

/**
 * Owns the showcase's state — on/off and the skin, both in the URL so a link reproduces
 * them — and hands the app its skin through the app's own `AppHost` extension point. Off,
 * the app gets its default host and nothing else renders.
 */
export const ShowcaseHost: React.FC<{ children: React.ReactElement }> = ({
  children,
}) => {
  const appDefault = React.useContext(AppHost);
  const [params, setParams] = useUrlState({
    showcase: urlString(),
    skin: urlString(),
  });
  // `?showcase=1` is the documented switch; `true` reads the same.
  const showcase = params.showcase === "1" || params.showcase === "true";
  const rawSkin = params.skin;
  const skin: Skin = isSkin(rawSkin) ? rawSkin : "fluent";

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!isToggleKey(e)) return;
      e.preventDefault();
      // Turning it off also drops the skin: off means the app as it ships.
      setParams(showcase ? { showcase: null, skin: null } : { showcase: "1" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showcase, setParams]);

  const host: AppHostValue = React.useMemo(() => {
    if (!showcase) return appDefault;
    const { adapter, className } = SKINS[skin];
    return className ? { ui: adapter, className } : { ui: adapter };
  }, [showcase, skin, appDefault]);

  return (
    <>
      <AppHost.Provider value={host}>{children}</AppHost.Provider>
      {showcase ? (
        <Overlay
          skin={skin}
          onSkinChange={(next) =>
            setParams({ skin: next === "fluent" ? null : next })
          }
          onClose={() => setParams({ showcase: null, skin: null })}
        />
      ) : null}
    </>
  );
};
