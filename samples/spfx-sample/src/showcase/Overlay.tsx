import * as React from "react";
import * as ReactDOM from "react-dom";
import { SpeelUIProvider, useSpeelUI } from "@speel/react";
import { fluentV8Adapter } from "@speel/react/fluent-v8";
import { DOCS_BASE, FEATURES, type FeatureEntry } from "./registry";
import { SKINS, type Skin } from "./skins";

interface Marker {
  id: string;
  top: number;
  left: number;
}

/** Half a badge: it is centred on its point. */
const BADGE_HALF = 11;

/**
 * Where each `[data-feature]` area is on the page, in document coordinates. A badge sits on
 * its area's top-right corner, pulled in to stay on the page: an area at the right edge (a
 * panel's), or one still sliding in when measured, would otherwise widen the page.
 */
function measure(): Marker[] {
  const maxRight = document.documentElement.clientWidth - BADGE_HALF;
  return Array.from(document.querySelectorAll<HTMLElement>("[data-feature]"))
    .map((el) => {
      const r = el.getBoundingClientRect();
      return {
        id: el.dataset["feature"] ?? "",
        top: r.top + window.scrollY,
        left: Math.min(r.right, maxRight) + window.scrollX,
        visible: r.width > 0 || r.height > 0,
      };
    })
    .filter((m) => m.visible)
    .map(({ id, top, left }) => ({ id, top, left }));
}

/** Re-measures the marked areas whenever the page changes shape. */
function useMarkers(): Marker[] {
  const [markers, setMarkers] = React.useState<Marker[]>([]);
  React.useEffect(() => {
    let frame = 0;
    const schedule = (): void => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        setMarkers((prev) => {
          const next = measure();
          return JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
        });
      });
    };
    schedule();
    const observer = new MutationObserver((records) => {
      // The overlay's own layer changing is not the page changing shape.
      if (
        records.every((r) =>
          (r.target as Element).closest?.("[data-showcase-layer]"),
        )
      )
        return;
      schedule();
    });
    // Elements coming and going is what moves the marked areas; a SharePoint page churns
    // style and class attributes constantly, so only the attributes that add or hide a
    // marked area are watched. Resizes and scrolls (any scroller) re-measure too.
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-feature", "hidden", "aria-hidden"],
    });
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
    };
  }, []);
  return markers;
}

const entryFor = (id: string): FeatureEntry =>
  FEATURES.find((f) => f.id === id) ?? {
    id,
    title: id,
    capabilities: [],
    docs: [],
  };

const badgeStyle: React.CSSProperties = {
  position: "absolute",
  transform: "translate(-50%, -50%)",
  zIndex: 999997,
  width: 22,
  height: 22,
  borderRadius: 11,
  border: "2px solid #fff",
  background: "#7c3aed",
  color: "#fff",
  font: "600 11px/18px sans-serif",
  textAlign: "center",
  padding: 0,
  cursor: "pointer",
  boxShadow: "0 1px 4px rgba(0,0,0,0.3)",
};

const panelStyle: React.CSSProperties = {
  position: "fixed",
  top: 0,
  right: 0,
  bottom: 0,
  width: 360,
  zIndex: 999998,
  overflowY: "auto",
  background: "#fff",
  color: "#201f1e",
  borderLeft: "3px solid #7c3aed",
  boxShadow: "-4px 0 16px rgba(0,0,0,0.15)",
  padding: 16,
  font: "14px/1.45 'Segoe UI', sans-serif",
};

const launcherStyle: React.CSSProperties = {
  position: "fixed",
  right: 16,
  bottom: 16,
  zIndex: 999997,
  border: "none",
  borderRadius: 16,
  padding: "6px 14px",
  background: "#7c3aed",
  color: "#fff",
  font: "600 13px sans-serif",
  cursor: "pointer",
  boxShadow: "0 2px 8px rgba(0,0,0,0.3)",
};

const Feature: React.FC<{ entry: FeatureEntry }> = ({ entry }) => {
  const ui = useSpeelUI();
  const byPkg = new Map<string, string[]>();
  for (const c of entry.capabilities)
    byPkg.set(c.pkg, [...(byPkg.get(c.pkg) ?? []), c.api]);
  return (
    <section>
      <h3 style={{ margin: "16px 0 8px", fontSize: 16 }}>{entry.title}</h3>
      {[...byPkg].map(([pkg, apis]) => (
        <div key={pkg} style={{ marginBottom: 8 }}>
          <div style={{ fontWeight: 600 }}>{pkg}</div>
          <ul style={{ margin: "2px 0 0", paddingLeft: 18 }}>
            {apis.map((api) => (
              <li key={api}>
                <code>{api}</code>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {entry.docs.length > 0 ? (
        <>
          <div style={{ fontWeight: 600, marginTop: 8 }}>Docs</div>
          <ul style={{ margin: "2px 0 0", paddingLeft: 18 }}>
            {entry.docs.map((doc) => (
              <li key={doc}>
                <ui.Link href={DOCS_BASE + doc} target="_blank" text={doc} />
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
};

const Panel: React.FC<{
  selected: string | null;
  skin: Skin;
  onSkinChange: (s: Skin) => void;
  onClose: () => void;
  onHide: () => void;
}> = ({ selected, skin, onSkinChange, onClose, onHide }) => {
  const ui = useSpeelUI();
  const shown = selected ? [entryFor(selected)] : FEATURES;
  return (
    <aside aria-label="Showcase" data-showcase="panel" style={panelStyle}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <strong style={{ flex: 1, fontSize: 18 }}>How this is built</strong>
        <ui.IconButton
          iconName="ChromeMinimize"
          title="Hide panel"
          onClick={onHide}
        />
        <ui.IconButton
          iconName="Cancel"
          title="Turn off showcase"
          onClick={onClose}
        />
      </div>
      <div style={{ marginTop: 12 }}>
        <ui.Dropdown
          label="Skin"
          value={skin}
          options={(Object.keys(SKINS) as Skin[]).map((key) => ({
            key,
            text: SKINS[key].label,
            data: key,
          }))}
          onChange={(v) => onSkinChange(v as Skin)}
        />
      </div>
      {shown.map((entry) => (
        <Feature key={entry.id} entry={entry} />
      ))}
    </aside>
  );
};

/**
 * The showcase's visible layer, drawn over the page: a numbered badge on each marked area,
 * and a side panel naming the speel capabilities behind the chosen one. It always renders in
 * Fluent, whatever skin the app is in, so switching skins never moves the switch.
 */
export const Overlay: React.FC<{
  skin: Skin;
  onSkinChange: (s: Skin) => void;
  onClose: () => void;
}> = ({ skin, onSkinChange, onClose }) => {
  const markers = useMarkers();
  // undefined: panel hidden; null: all features; an id: that feature.
  const [selected, setSelected] = React.useState<string | null | undefined>(
    undefined,
  );
  return ReactDOM.createPortal(
    <SpeelUIProvider ui={fluentV8Adapter}>
      <div data-showcase="layer" data-showcase-layer="">
        {markers.map((m, i) => (
          <button
            key={`${m.id}-${i}`}
            type="button"
            data-showcase="badge"
            aria-label={`How this is built: ${entryFor(m.id).title}`}
            title={entryFor(m.id).title}
            style={{ ...badgeStyle, top: m.top, left: m.left }}
            onClick={() => setSelected(m.id)}
          >
            {i + 1}
          </button>
        ))}
        {selected === undefined ? (
          <button
            type="button"
            data-showcase="launcher"
            style={launcherStyle}
            onClick={() => setSelected(null)}
          >
            Showcase
          </button>
        ) : (
          <Panel
            selected={selected}
            skin={skin}
            onSkinChange={onSkinChange}
            onClose={onClose}
            onHide={() => setSelected(undefined)}
          />
        )}
      </div>
    </SpeelUIProvider>,
    document.body,
  );
};
