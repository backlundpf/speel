import * as React from "react";
import {
  SpeelTable,
  useSpeelUI,
  useUrlState,
  urlString,
  type AppDefaultView,
} from "@speel/react";
import { Risk } from "../../entities/Risk";
import { useAppRoute } from "../useAppRoute";
import { projectLink } from "../shared/href";
import { useAppTableViews } from "../shared/useAppTableViews";
import { useRisks } from "./useRisks";
import { RiskPanel } from "./RiskPanel";
import { RiskMitigations } from "./RiskMitigations";
import {
  idColumn,
  mitigationsColumn,
  nextDueColumn,
  ownerColumn,
  ratingColumn,
  titleColumn,
} from "./riskColumns";

/** The register's own view: every row it loads. Users save their own beside it. */
const DEFAULT_VIEWS: readonly AppDefaultView[] = [
  { name: "Open risks", descriptor: { columns: [] } },
];

/** How the register can fold its rows. `rg`, not the portfolio's `g`: each screen keeps its
 *  own grouping. */
const GROUPINGS = {
  none: { text: "None", fields: [] as string[] },
  project: { text: "Project", fields: ["Project"] },
  owner: { text: "Owner", fields: ["Owner"] },
} as const;
type Grouping = keyof typeof GROUPINGS;
const isGrouping = (g: string | null): g is Grouping =>
  g !== null && g in GROUPINGS;

/** The portfolio risk register: open risks on open projects, highest rated first. */
export const RisksScreen: React.FC = () => {
  const ui = useSpeelUI();
  const [, navigate] = useAppRoute();
  const { rows, mitigationsOf, reload, failed } = useRisks();
  const views = useAppTableViews("rk", DEFAULT_VIEWS);
  const [{ rg }, setGroup] = useUrlState({ rg: urlString() });
  const grouping: Grouping = isGrouping(rg) ? rg : "none";
  const [groupOpen, setGroupOpen] = React.useState(false);
  const [open, setOpen] = React.useState<Risk | null>(null);

  if (views.loading) return null; // the store decides the layout; do not flash the default
  if (!rows) return <ui.Spinner label="Loading risks…" />;

  const today = new Date();
  // A risk's project, on its Risks tab: a place to go Back from.
  const openProject = (id: number): void =>
    navigate({ view: "projects", project: id, tab: "risks" });
  const toolbar = (
    <>
      {views.picker}
      <ui.Menu
        open={groupOpen}
        onOpenChange={setGroupOpen}
        sections={[
          {
            key: "group",
            title: "Group by",
            items: (Object.keys(GROUPINGS) as Grouping[]).map((key) => ({
              key,
              text: GROUPINGS[key].text,
              checked: key === grouping,
              onClick: () => setGroup({ rg: key === "none" ? null : key }),
            })),
          },
        ]}
        trigger={
          <ui.Button
            text={`Group: ${GROUPINGS[grouping].text}`}
            iconName="GroupList"
            appearance="subtle"
            ariaHasPopup="menu"
            ariaExpanded={groupOpen}
            onClick={() => setGroupOpen(!groupOpen)}
          />
        }
      />
    </>
  );

  return (
    <div data-feature="risks.register">
      <SpeelTable
        of={Risk}
        items={rows}
        width="100%"
        toolbar={toolbar}
        {...views.table}
        columnChooser
        search={{ placeholder: "Search risks" }}
        exportXlsx={{ fileNamePrefix: "risks" }}
        print={{ title: "Risk register" }}
        {...(grouping !== "none"
          ? { groupBy: [...GROUPINGS[grouping].fields] }
          : {})}
        columns={(r) => [
          idColumn,
          titleColumn(ui, setOpen),
          r.Project.with({
            render: (row) =>
              row.ProjectId ? (
                <ui.Link
                  href={projectLink(row.ProjectId, "risks")}
                  text={row.Project?.Title?.trim() || "(Untitled project)"}
                  onClick={() => openProject(row.ProjectId ?? 0)}
                />
              ) : null,
          }),
          ratingColumn,
          ownerColumn,
          mitigationsColumn(mitigationsOf, today),
          nextDueColumn(mitigationsOf, today),
        ]}
        rowActions={{ onView: setOpen }}
        emptyMessage={
          failed ? "Could not load risks." : "No open risks on open projects."
        }
      />
      <RiskPanel
        risk={open}
        onClose={() => setOpen(null)}
        onChanged={() => void reload()}
      >
        {(r) => (
          <RiskMitigations
            key={r.Id}
            risk={r}
            onChanged={() => void reload()}
          />
        )}
      </RiskPanel>
    </div>
  );
};
