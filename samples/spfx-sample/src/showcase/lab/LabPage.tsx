import * as React from "react";
import {
  SpeelProvider,
  useSpeelUI,
  useUrlState,
  urlString,
  type PeopleSearch,
  type SpeelEntityTableHandle,
} from "@speel/react";
import type { ProjectDashboardContext } from "../../speel/ProjectDashboardContext";
import { SKINS, isSkin, type Skin } from "../skins";
import { GroupedProjectsPanel } from "./GroupedProjectsPanel";
import { ProgramsSection } from "./ProgramsSection";
import { ArtifactsPanel } from "./ArtifactsPanel";
import { FixWaveDemo } from "./FixWaveDemo";
import { ModalSizingDemo } from "./ModalSizingDemo";

/** The skin select, drawn in whichever skin is current. Fluent is the default and leaves
 *  the URL bare; any other choice is written as `?skin=`. */
const SkinPicker: React.FC<{ skin: Skin; onChange: (s: Skin) => void }> = ({
  skin,
  onChange,
}) => {
  const ui = useSpeelUI();
  return (
    <div style={{ maxWidth: 240, marginBottom: 16 }}>
      <ui.Dropdown
        label="Skin"
        value={skin}
        options={(Object.keys(SKINS) as Skin[]).map((key) => ({
          key,
          text: SKINS[key].label,
          data: key,
        }))}
        onChange={(v) => onChange(v as Skin)}
      />
    </div>
  );
};

const LabBody: React.FC<{ ctx: ProjectDashboardContext }> = ({ ctx }) => {
  const groupedTableRef = React.useRef<SpeelEntityTableHandle>(null);
  const artifactsTableRef = React.useRef<SpeelEntityTableHandle>(null);
  return (
    <>
      <GroupedProjectsPanel tableRef={groupedTableRef} />
      <ProgramsSection ctx={ctx} />
      <ArtifactsPanel tableRef={artifactsTableRef} />
      <FixWaveDemo />
      <ModalSizingDemo />
    </>
  );
};

/**
 * The Lab: speel's edge-case and regression demos that are not tracker features, kept as a
 * live-test bed. Part of the removable showcase layer — the tracker never imports it.
 */
export const LabPage: React.FC<{
  ctx: ProjectDashboardContext;
  peopleSearch?: PeopleSearch;
}> = ({ ctx, peopleSearch }) => {
  const [params, setParams] = useUrlState({ skin: urlString() });
  const skin: Skin = isSkin(params.skin) ? params.skin : "fluent";
  const { adapter, className } = SKINS[skin];
  const tree = (
    <SpeelProvider
      // A new key per skin: the adapters' components are different component types, so a
      // remount is what a switch is anyway — this makes it explicit.
      key={skin}
      db={ctx}
      ui={adapter}
      {...(peopleSearch ? { peopleSearch } : {})}
    >
      <h2>Speel Lab</h2>
      <SkinPicker
        skin={skin}
        onChange={(next) =>
          setParams({ skin: next === "fluent" ? null : next })
        }
      />
      <LabBody ctx={ctx} />
    </SpeelProvider>
  );
  return className ? <div className={className}>{tree}</div> : tree;
};
