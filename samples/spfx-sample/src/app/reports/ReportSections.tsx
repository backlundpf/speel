import * as React from "react";
import { SpeelTable, useSpeelUI, type SpeelTableHandle } from "@speel/react";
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

/** One of the pack's sections: a region named by its heading, its actions on the heading's
 *  row (a table's own toolbar would be a band of its own above the column headers). */
const Section: React.FC<{
  title: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, actions, children }) => {
  const [id] = React.useState(() => `pt-report-section-${++nextId}`);
  return (
    <section className="pt-report-section" aria-labelledby={id}>
      <div className="pt-report-head">
        <h3 id={id} className="pt-card-title">
          {title}
        </h3>
        {actions}
      </div>
      {children}
    </section>
  );
};

type TableName = "projects" | "risks" | "mitigations" | "milestones" | "tasks";

/** A section's Excel export, for its heading row: through the table's handle, so the file
 *  covers what the table shows. */
const ExportButton: React.FC<{
  table: React.RefObject<SpeelTableHandle>;
  /** The section's title: five exports on one screen each say which they are. */
  section: string;
  fileNamePrefix: string;
}> = ({ table, section, fileNamePrefix }) => {
  const ui = useSpeelUI();
  return (
    <ui.IconButton
      iconName="ExcelDocument"
      title="Export Excel"
      ariaLabel={`Export ${section} to Excel`}
      onClick={() => table.current?.exportXlsx({ fileNamePrefix })}
    />
  );
};

/**
 * The pack's seven sections, in order, over one snapshot — a live preview's or a finalised
 * month's stored one alike. The table sections export to Excel from their heading row; the
 * project pages (section 3) are print only.
 */
export const ReportSections: React.FC<{
  snapshot: ReportSnapshot;
  month: string;
}> = ({ snapshot, month }) => {
  const { sections } = snapshot;
  const refs = {
    projects: React.useRef<SpeelTableHandle>(null),
    risks: React.useRef<SpeelTableHandle>(null),
    mitigations: React.useRef<SpeelTableHandle>(null),
    milestones: React.useRef<SpeelTableHandle>(null),
    tasks: React.useRef<SpeelTableHandle>(null),
  };
  const excel = (name: TableName, section: string): React.ReactElement => (
    <ExportButton
      table={refs[name]}
      section={section}
      fileNamePrefix={`report-${month}-${name}`}
    />
  );
  // A few rows each: sorting, but no column filters.
  const table = { width: "100%", filterable: false } as const;
  return (
    <div className="pt-stack" data-feature="reports.sections">
      <Section title="Executive summary">
        <SummaryTiles summary={sections.summary} />
      </Section>
      <Section
        title="Project summaries"
        actions={excel("projects", "Project summaries")}
      >
        <SpeelTable
          ref={refs.projects}
          of={ReportProjectEntry}
          items={sections.projects}
          getRowKey={(p) => String(p.ProjectId)}
          {...table}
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
      <Section title="Risk register" actions={excel("risks", "Risk register")}>
        <SpeelTable
          ref={refs.risks}
          of={ReportRiskRow}
          items={sections.risks}
          getRowKey={(r) => r.RiskId}
          {...table}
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
      <Section
        title="Mitigation strategies"
        actions={excel("mitigations", "Mitigation strategies")}
      >
        <SpeelTable
          ref={refs.mitigations}
          of={ReportMitigationRow}
          items={sections.mitigations}
          {...table}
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
      <Section
        title="Significant milestones"
        actions={excel("milestones", "Significant milestones")}
      >
        <SpeelTable
          ref={refs.milestones}
          of={ReportMilestoneRow}
          items={sections.milestones}
          {...table}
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
      <Section
        title="Upcoming tasks"
        actions={excel("tasks", "Upcoming tasks")}
      >
        <SpeelTable
          ref={refs.tasks}
          of={ReportTaskRow}
          items={sections.tasks}
          {...table}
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
