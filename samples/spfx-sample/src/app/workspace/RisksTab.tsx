import * as React from "react";
import {
  SpeelTable,
  useOverlays,
  useSpeelUI,
  useUrlState,
  urlString,
} from "@speel/react";
import type { Project } from "../../entities/Project";
import { Risk } from "../../entities/Risk";
import { useConfirmDelete } from "../shared/useConfirmDelete";
import { useRisks } from "../risks/useRisks";
import { RISK_SECTIONS, riskFormSections } from "../risks/riskForm";
import { deleteRiskAsync } from "../risks/deleteRisk";
import { riskId } from "../risks/rating";
import { RiskPanel } from "../risks/RiskPanel";
import { RiskMitigations } from "../risks/RiskMitigations";
import {
  idColumn,
  mitigationsColumn,
  openColumn,
  ownerColumn,
  ratingColumn,
  titleColumn,
} from "../risks/riskColumns";

type Show = "open" | "all";

/** A project's risk register: open risks by default, highest rated first. */
export const RisksTab: React.FC<{ project: Project }> = ({ project }) => {
  const ui = useSpeelUI();
  const { showForm, toast } = useOverlays();
  const confirmDelete = useConfirmDelete();
  const projectId = project.Id ?? 0;
  const { rows, mitigationsOf, reload, failed } = useRisks(projectId);
  const [open, setOpen] = React.useState<Risk | null>(null);
  // Which risks, not where the user is: a toggled pair, kept in the URL (replace).
  const [{ risks: showParam }, setShow] = useUrlState({ risks: urlString() });
  const show: Show = showParam === "all" ? "all" : "open";
  const today = new Date();

  const create = async (): Promise<void> => {
    // Pre-set nav + FK: relationship fixup carries the project at save (nav wins).
    const draft = Object.assign(new Risk(), {
      Project: project,
      ProjectId: project.Id ?? null,
    });
    const { action } = await showForm({
      surface: "panel",
      title: "New risk",
      entity: draft,
      mode: "create",
      sections: RISK_SECTIONS,
    });
    if (action === "submit") {
      toast.success("Risk created");
      void reload();
    }
  };
  const edit = async (r: Risk): Promise<void> => {
    const { action } = await showForm({
      surface: "panel",
      title: `Edit: ${riskId(r.Id ?? 0)} ${r.Title ?? ""}`,
      entity: r,
      mode: "edit",
      sections: riskFormSections(r),
    });
    if (action === "submit") {
      toast.success("Risk saved");
      void reload();
    }
  };
  const remove = async (r: Risk): Promise<void> => {
    await confirmDelete({
      title: "Delete risk?",
      message: `"${riskId(r.Id ?? 0)} ${r.Title ?? ""}" and its mitigations go to the site recycle bin.`,
      label: "Deleting risk…",
      run: (scope) => deleteRiskAsync(scope, r.Id ?? 0),
      done: "Risk deleted",
      attempted: () => void reload(),
    });
  };

  if (!rows) return <ui.Spinner label="Loading risks…" />;

  const items = show === "all" ? rows : rows.filter((r) => r.IsOpen !== false);
  const showButton = (value: Show, text: string): React.ReactElement => (
    <span className="pt-toggle" data-on={show === value || undefined}>
      <ui.Button
        text={text}
        appearance="subtle"
        {...(show === value ? { ariaCurrent: "true" as const } : {})}
        onClick={() => setShow({ risks: value === "all" ? "all" : null })}
      />
    </span>
  );
  const toolbar = (
    <>
      <ui.Button
        text="New risk"
        iconName="Add"
        appearance="primary"
        onClick={() => void create()}
      />
      <div role="group" aria-label="Show" className="pt-toggles">
        {showButton("open", "Open")}
        {showButton("all", "All")}
      </div>
    </>
  );

  return (
    <div data-feature="risks.table">
      <SpeelTable
        of={Risk}
        items={items}
        width="100%"
        toolbar={toolbar}
        search={{ placeholder: "Search risks" }}
        columns={(r) => [
          idColumn,
          titleColumn(ui, setOpen),
          ratingColumn,
          r.Likelihood,
          r.Impact,
          ownerColumn,
          mitigationsColumn(mitigationsOf, today),
          openColumn,
        ]}
        rowActions={{
          onEdit: (r) => void edit(r),
          onDelete: (r) => void remove(r),
        }}
        emptyMessage={
          failed
            ? "Could not load risks."
            : show === "all"
              ? "No risks yet — add one."
              : "No open risks — add one, or show All."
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
