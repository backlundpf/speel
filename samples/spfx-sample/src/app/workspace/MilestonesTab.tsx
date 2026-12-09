import * as React from "react";
import {
  SpeelEntityTable,
  useOverlays,
  useSpeelUI,
  type SpeelEntityTableHandle,
} from "@speel/react";
import type { Project } from "../../entities/Project";
import { Milestone } from "../../entities/Milestone";
import { HEALTH_LABEL, dueState } from "../projects/health";
import { useConfirmDelete } from "../shared/useConfirmDelete";
import { MILESTONE_SECTIONS } from "./milestoneForm";

/** A project's milestones in date order, each against its forecast (or planned) date. */
export const MilestonesTab: React.FC<{ project: Project }> = ({ project }) => {
  const ui = useSpeelUI();
  const { showForm, toast } = useOverlays();
  const confirmDelete = useConfirmDelete();
  const tableRef = React.useRef<SpeelEntityTableHandle>(null);
  const reload = (): void => void tableRef.current?.reload();
  const projectId = project.Id ?? 0;
  const today = new Date();

  const create = async (): Promise<void> => {
    // Pre-set nav + FK: relationship fixup carries the project at save (nav wins).
    const draft = Object.assign(new Milestone(), {
      Project: project,
      ProjectId: project.Id ?? null,
      Status: "Planned",
    });
    const { action } = await showForm({
      surface: "panel",
      title: "New milestone",
      entity: draft,
      mode: "create",
      sections: MILESTONE_SECTIONS,
    });
    if (action === "submit") {
      toast.success("Milestone created");
      reload();
    }
  };
  const edit = async (m: Milestone): Promise<void> => {
    const { action } = await showForm({
      title: `Edit: ${m.Title ?? ""}`,
      entity: m,
      mode: "edit",
      sections: MILESTONE_SECTIONS,
    });
    if (action === "submit") {
      toast.success("Milestone saved");
      reload();
    }
  };
  const remove = async (m: Milestone): Promise<void> => {
    const deleted = await confirmDelete({
      title: "Delete milestone?",
      message: `"${m.Title ?? "This milestone"}" goes to the site recycle bin.`,
      label: "Deleting milestone…",
      run: async (scope) => {
        const row = await scope.set(Milestone).findAsync(m.Id ?? 0);
        if (row) scope.set(Milestone).remove(row);
      },
      done: "Milestone deleted",
    });
    if (deleted) reload();
  };

  return (
    <div data-feature="milestones.table">
      <div style={{ marginBottom: 12 }}>
        <ui.Button
          text="New milestone"
          appearance="primary"
          onClick={() => void create()}
        />
      </div>
      <SpeelEntityTable
        ref={tableRef}
        of={Milestone}
        query={(s) =>
          s
            .where((m) => m.ProjectId.eq(projectId))
            .orderBy((m) => m.PlannedDate, "asc")
        }
        columns={(m) => [
          m.Title,
          m.Status,
          m.PlannedDate,
          m.ForecastDate,
          m.ActualDate,
          m.Significant.with({ align: "center" }),
          {
            key: "health",
            header: "Health",
            align: "center",
            // A forecast replaces the plan once there is one.
            render: (r) =>
              HEALTH_LABEL[
                dueState(
                  r.ForecastDate ?? r.PlannedDate,
                  r.Status === "Complete",
                  today,
                )
              ],
          },
        ]}
        rowActions={{
          onEdit: (m) => void edit(m),
          onDelete: (m) => void remove(m),
        }}
        emptyMessage="No milestones yet — add one."
        loadingMessage="Loading milestones…"
      />
    </div>
  );
};
