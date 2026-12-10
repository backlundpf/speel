import * as React from "react";
import { SpeelTable } from "@speel/react";
import {
  ReportMilestoneRow,
  ReportMitigationRow,
  ReportProjectEntry,
  ReportRiskRow,
  ReportTaskRow,
} from "../../entities/reportShapes";
import type { ReportSnapshot } from "./reportTypes";
import { SummaryTiles } from "./SummaryTiles";
import {
  milestoneStatusColumn,
  mitigationStatusColumn,
  ragColumn,
  ratingColumn,
  riskStateColumn,
  taskStatusColumn,
  trendColumn,
} from "./sectionColumns";

let nextId = 0;

/** One of the pack's sections: a region named by its heading. */
const Section: React.FC<{ title: string; children: React.ReactNode }> = ({
  title,
  children,
}) => {
  const [id] = React.useState(() => `pt-report-section-${++nextId}`);
  return (
    <section className="pt-report-section" aria-labelledby={id}>
      <h3 id={id} className="pt-card-title">
        {title}
      </h3>
      {children}
    </section>
  );
};

/**
 * The pack's seven sections, in order, over one snapshot — a live preview's or a finalised
 * month's stored one alike. The table sections export to Excel; the project pages (section 3)
 * are print only.
 */
export const ReportSections: React.FC<{
  snapshot: ReportSnapshot;
  month: string;
}> = ({ snapshot, month }) => {
  const { sections } = snapshot;
  const excel = (name: string) => ({
    fileNamePrefix: `report-${month}-${name}`,
  });
  // A few rows each: sorting, but no column filters.
  const table = { width: "100%", filterable: false } as const;
  return (
    <div className="pt-stack" data-feature="reports.sections">
      <Section title="Executive summary">
        <SummaryTiles summary={sections.summary} />
      </Section>
      <Section title="Project summaries">
        <SpeelTable
          of={ReportProjectEntry}
          items={sections.projects}
          getRowKey={(p) => String(p.ProjectId)}
          {...table}
          exportXlsx={excel("projects")}
          emptyMessage="No open projects."
          columns={(s) => [
            s.Title,
            s.Owner,
            ragColumn,
            s.PercentComplete.with({ align: "end" }),
            s.KeyUpdate.with({ wrap: true }),
          ]}
        />
      </Section>
      <Section title="Project detail">
        <p className="pt-meta">Project pages are in the print layout.</p>
      </Section>
      <Section title="Risk register">
        <SpeelTable
          of={ReportRiskRow}
          items={sections.risks}
          getRowKey={(r) => r.RiskId}
          {...table}
          exportXlsx={excel("risks")}
          emptyMessage="No risks to report."
          columns={(s) => [
            s.RiskId,
            s.Title.with({ wrap: true }),
            s.Project,
            s.Likelihood,
            s.Impact,
            ratingColumn,
            s.Owner,
            trendColumn,
            riskStateColumn,
          ]}
        />
      </Section>
      <Section title="Mitigation strategies">
        <SpeelTable
          of={ReportMitigationRow}
          items={sections.mitigations}
          {...table}
          exportXlsx={excel("mitigations")}
          emptyMessage="No mitigations."
          columns={(s) => [
            s.RiskId,
            s.Strategy,
            s.ActionPlan.with({ wrap: true }),
            s.Owner,
            s.DueDate,
            mitigationStatusColumn,
          ]}
        />
      </Section>
      <Section title="Significant milestones">
        <SpeelTable
          of={ReportMilestoneRow}
          items={sections.milestones}
          {...table}
          exportXlsx={excel("milestones")}
          emptyMessage="No significant milestones in the window."
          columns={(s) => [
            s.Title,
            s.Project,
            s.PlannedDate,
            s.ActualOrForecast,
            milestoneStatusColumn,
          ]}
        />
      </Section>
      <Section title="Upcoming tasks">
        <SpeelTable
          of={ReportTaskRow}
          items={sections.tasks}
          {...table}
          exportXlsx={excel("tasks")}
          emptyMessage="No tasks due next month."
          columns={(s) => [
            s.Title,
            s.Project,
            s.AssignedTo,
            s.DueDate,
            taskStatusColumn,
          ]}
        />
      </Section>
    </div>
  );
};
