import * as React from "react";
import {
  SpeelTable,
  useOverlays,
  useSpeelUI,
  type ColumnDescriptor,
} from "@speel/react";
import { ProjectStatus } from "../../entities/ProjectStatus";
import { Card } from "../shared/Card";
import { StatusPill } from "../shared/StatusPill";
import { monthName } from "./months";
import { RagBadge } from "./RagBadge";
import { filledSections } from "./StatusMonthCard";

/**
 * The months no longer open for statuses, newest first. A month opens its status read-only in
 * a panel.
 */
export const PastMonths: React.FC<{
  rows: readonly ProjectStatus[];
  /** The open months: they are cards above, not rows here. */
  open: readonly string[];
}> = ({ rows, open }) => {
  const ui = useSpeelUI();
  const { showForm } = useOverlays();
  const today = new Date();
  const past = rows
    .filter((r) => !open.includes(r.Month ?? ""))
    .sort((a, b) => (b.Month ?? "").localeCompare(a.Month ?? ""));
  const label = (r: ProjectStatus): string =>
    r.Month ? monthName(r.Month, today) : "(No month)";

  const view = (r: ProjectStatus): void =>
    void showForm({
      surface: "panel",
      title: `${label(r)} status`,
      entity: r,
      mode: "view",
      allowEdit: false,
      sections: filledSections(r),
    });

  const monthColumn: ColumnDescriptor<ProjectStatus> = {
    key: "Month",
    render: (r) => <ui.Link text={label(r)} onClick={() => view(r)} />,
    sortValue: (r) => r.Month ?? "",
    exportValue: (r) => r.Month ?? "",
  };
  const ragColumn: ColumnDescriptor<ProjectStatus> = {
    key: "Rag",
    render: (r) => <RagBadge rag={r.Rag} />,
  };
  const stateColumn: ColumnDescriptor<ProjectStatus> = {
    key: "State",
    render: (r) => <StatusPill status={r.State} />,
  };

  return (
    <div data-feature="status.history">
      <Card title="Past months">
        {past.length === 0 ? (
          <p className="pt-meta">No earlier months yet.</p>
        ) : (
          <SpeelTable
            of={ProjectStatus}
            items={past}
            width="100%"
            // A handful of rows: sorting, but no column filters.
            filterable={false}
            columns={(s) => [
              monthColumn,
              ragColumn,
              s.PercentComplete.with({ align: "end" }),
              s.KeyUpdate.with({ wrap: true }),
              stateColumn,
            ]}
          />
        )}
      </Card>
    </div>
  );
};
