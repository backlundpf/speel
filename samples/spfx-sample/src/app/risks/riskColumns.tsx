import * as React from "react";
import type { ColumnDescriptor, SpeelUIAdapter } from "@speel/react";
import type { Risk } from "../../entities/Risk";
import type { Mitigation } from "../../entities/Mitigation";
import { HealthBadge } from "../shared/HealthBadge";
import { PersonaName } from "../shared/PersonaName";
import { StatusPill } from "../shared/StatusPill";
import { shortDate } from "../shared/dates";
import { RatingBadge } from "./RatingBadge";
import { mitigationSummary, rating, riskId, type Rating } from "./rating";

// The columns both risk tables share. A risk's ID, rating and mitigation counts are computed,
// so each column brings its own sort and export value.

const ratingOf = (r: Risk): Rating | null => rating(r.Likelihood, r.Impact);

export const idColumn: ColumnDescriptor<Risk> = {
  key: "riskId",
  header: "ID",
  render: (r) => <span className="pt-meta">{riskId(r.Id ?? 0)}</span>,
  sortValue: (r) => r.Id ?? 0,
  exportValue: (r) => riskId(r.Id ?? 0),
};

export const titleColumn = (
  ui: SpeelUIAdapter,
  onOpen: (r: Risk) => void,
): ColumnDescriptor<Risk> => ({
  key: "Title",
  render: (r) => (
    <ui.Link
      text={r.Title?.trim() || "(Untitled risk)"}
      onClick={() => onOpen(r)}
    />
  ),
});

export const ratingColumn: ColumnDescriptor<Risk> = {
  key: "rating",
  header: "Rating",
  render: (r) => <RatingBadge rating={ratingOf(r)} />,
  sortValue: (r) => ratingOf(r)?.score ?? 0,
  exportValue: (r) => ratingOf(r)?.band ?? "",
};

export const ownerColumn: ColumnDescriptor<Risk> = {
  key: "Owner",
  render: (r) => <PersonaName person={r.Owner} />,
};

export const openColumn: ColumnDescriptor<Risk> = {
  key: "IsOpen",
  header: "Status",
  render: (r) => <StatusPill status={r.IsOpen === false ? "Closed" : "Open"} />,
  exportValue: (r) => (r.IsOpen === false ? "Closed" : "Open"),
};

/** The count, and how many are overdue, as an icon and text. */
export const mitigationsColumn = (
  mitigationsOf: (r: Risk) => readonly Mitigation[],
  today: Date,
): ColumnDescriptor<Risk> => {
  const summary = (r: Risk): ReturnType<typeof mitigationSummary> =>
    mitigationSummary(mitigationsOf(r), today);
  return {
    key: "mitigations",
    header: "Mitigations",
    render: (r) => {
      const s = summary(r);
      return (
        <span className="pt-cell-row">
          <span>{s.total}</span>
          {s.overdue > 0 && (
            <HealthBadge health="late" label={`${s.overdue} overdue`} />
          )}
        </span>
      );
    },
    sortValue: (r) => summary(r).total,
    exportValue: (r) => {
      const s = summary(r);
      return s.overdue > 0 ? `${s.total} (${s.overdue} overdue)` : s.total;
    },
  };
};

/** The earliest due date among the mitigations not yet done. */
export const nextDueColumn = (
  mitigationsOf: (r: Risk) => readonly Mitigation[],
  today: Date,
): ColumnDescriptor<Risk> => {
  const next = (r: Risk): Date | null =>
    mitigationSummary(mitigationsOf(r), today).nextDue;
  return {
    key: "nextDue",
    header: "Next mitigation due",
    render: (r) => {
      const d = next(r);
      return d ? shortDate(d, today) : <span className="pt-meta">—</span>;
    },
    sortValue: (r) => next(r)?.getTime() ?? Infinity,
    exportValue: (r) => next(r) ?? null,
  };
};
