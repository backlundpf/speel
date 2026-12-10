import * as React from "react";
import type { ColumnDescriptor } from "@speel/react";
import type {
  ReportMilestoneRow,
  ReportMitigationRow,
  ReportProjectEntry,
  ReportRiskRow,
  ReportTaskRow,
} from "../../entities/reportShapes";
import { HealthBadge } from "../shared/HealthBadge";
import { StatusPill } from "../shared/StatusPill";
import { RatingBadge } from "../risks/RatingBadge";
import type { RiskBand } from "../risks/rating";
import { RagBadge } from "../status/RagBadge";
import type { Trend } from "./reportTypes";

// The pack's computed columns: each renders a badge and exports the plain word.

export const ragColumn: ColumnDescriptor<ReportProjectEntry> = {
  key: "Rag",
  render: (r) => <RagBadge rag={r.Rag} />,
  exportValue: (r) => r.Rag ?? "No status",
};

const isBand = (b: string | null): b is RiskBand =>
  b === "High" || b === "Medium" || b === "Low";

export const ratingColumn: ColumnDescriptor<ReportRiskRow> = {
  key: "Rating",
  render: (r) => (
    <RatingBadge
      rating={
        r.Score !== null && isBand(r.Rating)
          ? { score: r.Score, band: r.Rating }
          : null
      }
    />
  ),
  sortValue: (r) => r.Score ?? 0,
  exportValue: (r) => r.Rating ?? "",
};

const TREND: Record<Trend, string> = {
  Up: "↑ Up",
  Down: "↓ Down",
  Same: "→ Same",
  New: "New",
  "—": "—",
};

export const trendColumn: ColumnDescriptor<ReportRiskRow> = {
  key: "Trend",
  render: (r) => <span>{TREND[r.Trend] ?? r.Trend}</span>,
  exportValue: (r) => r.Trend,
};

export const riskStateColumn: ColumnDescriptor<ReportRiskRow> = {
  key: "State",
  render: (r) => <StatusPill status={r.State} />,
};

/** Overdue as the danger badge, anything else as its pill. */
const statusCell = (status: string | null): React.ReactNode =>
  status === "Overdue" ? (
    <HealthBadge health="late" label="Overdue" />
  ) : (
    <StatusPill status={status} />
  );

export const mitigationStatusColumn: ColumnDescriptor<ReportMitigationRow> = {
  key: "Status",
  render: (r) => statusCell(r.Status),
};

export const milestoneStatusColumn: ColumnDescriptor<ReportMilestoneRow> = {
  key: "Status",
  render: (r) => statusCell(r.Status),
};

export const taskStatusColumn: ColumnDescriptor<ReportTaskRow> = {
  key: "Status",
  render: (r) => <StatusPill status={r.Status} />,
};
