import * as React from "react";
import {
  SpeelEntityTable,
  type SpeelEntityTableHandle,
  type SpeelEntityTableProps,
} from "@speel/react";
import { Milestone } from "../../entities/Milestone";
import { HEALTH_LABEL, dueState } from "../projects/health";
import { StatusPill } from "./StatusPill";
import { HealthBadge } from "./HealthBadge";

/** A project's milestones in date order, each against its forecast (or planned) date. */
export const MilestonesTable: React.FC<{
  projectId: number;
  /** The toolbar row's main action. */
  toolbar?: React.ReactNode;
  rowActions?: SpeelEntityTableProps<Milestone>["rowActions"];
  emptyMessage: string;
  tableRef?: React.Ref<SpeelEntityTableHandle>;
}> = ({ projectId, toolbar, rowActions, emptyMessage, tableRef }) => {
  const today = new Date();
  const healthOf = (r: Milestone) =>
    dueState(r.ForecastDate ?? r.PlannedDate, r.Status === "Complete", today);
  return (
    <div data-feature="milestones.table">
      <SpeelEntityTable
        ref={tableRef}
        of={Milestone}
        width="100%"
        {...(toolbar ? { toolbar } : {})}
        query={(s) =>
          s
            .where((m) => m.ProjectId.eq(projectId))
            .orderBy((m) => m.PlannedDate, "asc")
        }
        columns={(m) => [
          m.Title,
          m.Status.with({ render: (r) => <StatusPill status={r.Status} /> }),
          m.PlannedDate,
          m.ForecastDate,
          m.ActualDate,
          m.Significant.with({ align: "center" }),
          {
            key: "health",
            header: "Health",
            // A forecast replaces the plan once there is one. A complete milestone has
            // nothing left to stand against.
            render: (r) =>
              r.Status === "Complete" ? null : (
                <HealthBadge health={healthOf(r)} />
              ),
            exportValue: (r) =>
              r.Status === "Complete" ? "" : HEALTH_LABEL[healthOf(r)],
            sortValue: (r) =>
              (r.ForecastDate ?? r.PlannedDate)?.getTime() ?? Infinity,
          },
        ]}
        {...(rowActions ? { rowActions } : {})}
        emptyMessage={emptyMessage}
        loadingMessage="Loading milestones…"
      />
    </div>
  );
};
