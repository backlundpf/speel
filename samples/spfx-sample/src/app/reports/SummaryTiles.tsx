import * as React from "react";
import type { ReportSummaryData } from "./reportTypes";

/** Section 1's seven numbers, in order, with their labels. */
export const SUMMARY_COUNTS: readonly [keyof ReportSummaryData, string][] = [
  ["ActiveProjects", "Active projects"],
  ["OnTrack", "On track"],
  ["AtRisk", "At risk"],
  ["OffTrack", "Off track"],
  ["NoStatus", "No status"],
  ["OpenHighRisks", "Open high risks"],
  ["MilestonesCompleted", "Milestones completed"],
];

/** Section 1: the month in seven numbers. */
export const SummaryTiles: React.FC<{ summary: ReportSummaryData }> = ({
  summary,
}) => (
  <dl className="pt-tiles">
    {SUMMARY_COUNTS.map(([key, label]) => (
      <div key={key} className="pt-tile">
        <dt className="pt-meta">{label}</dt>
        <dd className="pt-tile-value">{String(summary[key])}</dd>
      </div>
    ))}
  </dl>
);
