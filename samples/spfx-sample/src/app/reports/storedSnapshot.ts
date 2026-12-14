// Structural, no speel runtime: a snapshot as its columns and rows store it, and back.
import type {
  ReportMilestoneData,
  ReportMitigationData,
  ReportProjectData,
  ReportRiskData,
  ReportSnapshot,
  ReportSummaryData,
  ReportTaskData,
} from "./reportTypes";

export interface ReportColumns {
  Summary: ReportSummaryData;
  Risks: ReportRiskData[];
  Mitigations: ReportMitigationData[];
  Milestones: ReportMilestoneData[];
  Tasks: ReportTaskData[];
}

/** The MonthlyReport columns a snapshot fills; the projects go in ReportProject rows. */
export const reportColumns = (s: ReportSnapshot): ReportColumns => ({
  Summary: s.sections.summary,
  Risks: s.sections.risks,
  Mitigations: s.sections.mitigations,
  Milestones: s.sections.milestones,
  Tasks: s.sections.tasks,
});

type Nullable<T> = { [K in keyof T]: T[K] | null };

const EMPTY_SUMMARY: ReportSummaryData = {
  Version: 1,
  GeneratedAt: new Date(0),
  ActiveProjects: 0,
  OnTrack: 0,
  AtRisk: 0,
  OffTrack: 0,
  NoStatus: 0,
  OpenHighRisks: 0,
  MilestonesCompleted: 0,
};

/** The snapshot a stored report holds: empty columns read as empty sections, projects by
 *  title. */
export function snapshotFromStored(
  report: { Month: string | null } & Nullable<ReportColumns>,
  entries: readonly { Entry: ReportProjectData | null }[],
): ReportSnapshot {
  const summary = report.Summary ?? EMPTY_SUMMARY;
  return {
    version: 1,
    month: report.Month ?? "",
    generatedAt: summary.GeneratedAt,
    sections: {
      summary,
      projects: entries
        .map((e) => e.Entry)
        .filter((e): e is ReportProjectData => e !== null)
        .sort((a, b) => a.Title.localeCompare(b.Title)),
      risks: report.Risks ?? [],
      mitigations: report.Mitigations ?? [],
      milestones: report.Milestones ?? [],
      tasks: report.Tasks ?? [],
    },
  };
}
