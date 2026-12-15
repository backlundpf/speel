import * as React from "react";
import {
  SpeelTable,
  useOverlays,
  useSpeelUI,
  type ColumnDescriptor,
  type FormSection,
} from "@speel/react";
import { ProjectStatus } from "../../entities/ProjectStatus";
import { isSubmittedState } from "../../entities/statusValues";
import { Card } from "./Card";
import { StatusPill } from "./StatusPill";
import { filledFields } from "./fields";
import { monthName } from "../status/months";
import { RagBadge } from "../status/RagBadge";
import { STATUS_SECTIONS } from "../status/statusForm";
import { oneEachMonth } from "../status/statusRules";

/** The status form's sections with only what `status` holds: how a final month reads. */
export function filledSections(status: ProjectStatus): FormSection[] {
  return STATUS_SECTIONS.map((s) => ({
    ...s,
    fields: filledFields(status, s.fields),
  })).filter((s) => s.fields.length > 0);
}

/** Statuses as rows, in the order given: a month opens its status read-only in a panel. */
export const StatusTable: React.FC<{ rows: ProjectStatus[] }> = ({ rows }) => {
  const ui = useSpeelUI();
  const { showForm } = useOverlays();
  const today = new Date();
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
    <SpeelTable
      of={ProjectStatus}
      items={rows}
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
  );
};

/** A project's reported statuses — submitted or locked, one a month — newest first. A draft
 *  is never shown, whoever could read it. */
export const StatusHistory: React.FC<{
  statuses: readonly ProjectStatus[];
}> = ({ statuses }) => {
  const reported = oneEachMonth(
    statuses.filter((s) => isSubmittedState(s.State)),
  ).sort((a, b) => (b.Month ?? "").localeCompare(a.Month ?? ""));
  return (
    <Card title="Status history">
      {reported.length === 0 ? (
        <p className="pt-meta">No status yet.</p>
      ) : (
        <StatusTable rows={reported} />
      )}
    </Card>
  );
};
