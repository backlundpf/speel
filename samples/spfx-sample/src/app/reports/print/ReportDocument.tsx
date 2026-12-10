import * as React from "react";
import type {
  ReportMilestoneData,
  ReportMitigationData,
  ReportProjectData,
  ReportRiskData,
  ReportSnapshot,
  ReportTaskData,
} from "../reportTypes";
import { SUMMARY_COUNTS } from "../SummaryTiles";
import { TREND_TEXT } from "../trend";

// The printed pack: plain elements and rp-* classes only — no adapter, no skin, no icons — so
// it prints the same whichever skin opened it. One renderer for every month: a finalised
// month's stored snapshot and a live preview alike.

/** "October 2026": a printed month always carries its year. */
export const printMonth = (key: string, locale?: string): string => {
  const [y, m] = key.split("-").map(Number);
  return new Date(y!, m! - 1, 1).toLocaleDateString(locale, {
    month: "long",
    year: "numeric",
  });
};

/** "Dec 10, 2026": a printed date always carries its year. */
const day = (d: Date | null): string =>
  d
    ? d.toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";

const text = (s: string | null | undefined): string =>
  s === null || s === undefined || s === "" ? "—" : s;

const percent = (n: number | null): string => (n === null ? "—" : `${n}%`);

/** One column: its header, how a row reads, whether it is a number, and whether its short
 *  value must stay on one line ("R-01", "→ Same", a date). */
interface Column<T> {
  header: string;
  cell: (row: T) => string;
  numeric?: boolean;
  nowrap?: boolean;
}

const cellClass = (c: Column<never>): string | undefined =>
  [c.numeric && "rp-num", c.nowrap && "rp-nowrap"].filter(Boolean).join(" ") ||
  undefined;

/** A section's table: its header row repeats on every printed page. */
function Table<T>({
  rows,
  columns,
  empty,
}: {
  rows: readonly T[];
  columns: readonly Column<T>[];
  empty: string;
}): React.ReactElement {
  if (rows.length === 0) return <p className="rp-empty">{empty}</p>;
  return (
    <table className="rp-table">
      <thead>
        <tr>
          {columns.map((c) => (
            <th key={c.header} className={cellClass(c as Column<never>)}>
              {c.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i}>
            {columns.map((c) => (
              <td key={c.header} className={cellClass(c as Column<never>)}>
                {c.cell(row)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const PROJECT_COLUMNS: readonly Column<ReportProjectData>[] = [
  { header: "Project", cell: (p) => p.Title },
  { header: "Owner", cell: (p) => text(p.Owner) },
  { header: "Status", cell: (p) => p.Rag ?? "No status" },
  {
    header: "% Complete",
    cell: (p) => percent(p.PercentComplete),
    numeric: true,
    nowrap: true,
  },
  { header: "Key Update", cell: (p) => text(p.KeyUpdate) },
];

const RISK_COLUMNS: readonly Column<ReportRiskData>[] = [
  { header: "ID", cell: (r) => r.RiskId, nowrap: true },
  { header: "Risk", cell: (r) => text(r.Title) },
  { header: "Project", cell: (r) => text(r.Project) },
  { header: "Likelihood", cell: (r) => text(r.Likelihood), nowrap: true },
  { header: "Impact", cell: (r) => text(r.Impact), nowrap: true },
  {
    header: "Rating",
    nowrap: true,
    cell: (r) =>
      r.Rating && r.Score !== null ? `${r.Rating} (${r.Score})` : "—",
  },
  { header: "Owner", cell: (r) => text(r.Owner) },
  {
    header: "Trend",
    cell: (r) => TREND_TEXT[r.Trend] ?? r.Trend,
    nowrap: true,
  },
  { header: "Status", cell: (r) => r.State, nowrap: true },
];

const MITIGATION_COLUMNS: readonly Column<ReportMitigationData>[] = [
  { header: "Risk ID", cell: (m) => m.RiskId, nowrap: true },
  { header: "Strategy", cell: (m) => text(m.Strategy) },
  { header: "Action Plan", cell: (m) => text(m.ActionPlan) },
  { header: "Owner", cell: (m) => text(m.Owner) },
  { header: "Due Date", cell: (m) => day(m.DueDate), nowrap: true },
  { header: "Status", cell: (m) => text(m.Status) },
];

const MILESTONE_COLUMNS: readonly Column<ReportMilestoneData>[] = [
  { header: "Milestone", cell: (m) => text(m.Title) },
  { header: "Project", cell: (m) => text(m.Project) },
  { header: "Planned Date", cell: (m) => day(m.PlannedDate), nowrap: true },
  {
    header: "Actual/Forecast",
    cell: (m) => day(m.ActualOrForecast),
    nowrap: true,
  },
  { header: "Status", cell: (m) => text(m.Status) },
];

const TASK_COLUMNS: readonly Column<ReportTaskData>[] = [
  { header: "Task", cell: (t) => text(t.Title) },
  { header: "Project", cell: (t) => text(t.Project) },
  { header: "Assigned to", cell: (t) => text(t.AssignedTo) },
  { header: "Due Date", cell: (t) => day(t.DueDate), nowrap: true },
  { header: "Status", cell: (t) => text(t.Status) },
];

/** A section, named by its heading. */
const Section: React.FC<{ n: number; title: string }> = ({
  n,
  title,
  children,
}) => (
  <section
    className="rp-section"
    data-section={n}
    aria-labelledby={`rp-section-${n}`}
  >
    <h2 id={`rp-section-${n}`}>{title}</h2>
    {children}
  </section>
);

/** Section 3's page for one project: its facts, then the month's four answers. */
const ProjectPage: React.FC<{ project: ReportProjectData }> = ({
  project: p,
}) => (
  <article className="rp-project">
    <h3>{p.Title}</h3>
    <p className="rp-facts">
      Owner: {text(p.Owner)} · Status: {p.Rag ?? "No status"} · % Complete:{" "}
      {percent(p.PercentComplete)}
    </p>
    <dl>
      <dt>Objective</dt>
      <dd>{text(p.Objective)}</dd>
      <dt>Progress This Month</dt>
      <dd>{text(p.Progress)}</dd>
      <dt>Issues/Blockers</dt>
      <dd>{text(p.Issues)}</dd>
      <dt>Next Steps</dt>
      <dd>{text(p.NextSteps)}</dd>
    </dl>
  </article>
);

/** The whole pack, for paper: a cover, then the seven sections, each on a new page. */
export const ReportDocument: React.FC<{
  snapshot: ReportSnapshot;
  /** The month is final and this is its stored pack: no watermark. */
  final: boolean;
  finalisedBy: string | null;
  finalisedAt: Date | null;
}> = ({ snapshot, final, finalisedBy, finalisedAt }) => {
  const { sections } = snapshot;
  return (
    <main className="rp-report">
      {!final && (
        <p className="rp-watermark" aria-hidden="true">
          Draft preview — not finalised
        </p>
      )}
      <header className="rp-cover">
        <h1>Monthly report — {printMonth(snapshot.month)}</h1>
        <p>
          {final
            ? `Finalised ${day(finalisedAt)} by ${finalisedBy ?? "someone"}`
            : `Generated ${day(snapshot.generatedAt)} · Draft preview, not finalised`}
        </p>
      </header>
      <Section n={1} title="Executive summary">
        <table className="rp-table rp-counts">
          <tbody>
            {SUMMARY_COUNTS.map(([key, label]) => (
              <tr key={key}>
                <th scope="row">{label}</th>
                <td className="rp-num">{String(sections.summary[key])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      <Section n={2} title="Project summaries">
        <Table
          rows={sections.projects}
          columns={PROJECT_COLUMNS}
          empty="No open projects."
        />
      </Section>
      <Section n={3} title="Project detail">
        {sections.projects.length === 0 ? (
          <p className="rp-empty">No open projects.</p>
        ) : (
          sections.projects.map((p) => (
            <ProjectPage key={p.ProjectId} project={p} />
          ))
        )}
      </Section>
      <Section n={4} title="Risk register">
        <Table
          rows={sections.risks}
          columns={RISK_COLUMNS}
          empty="No risks to report."
        />
      </Section>
      <Section n={5} title="Mitigation strategies">
        <Table
          rows={sections.mitigations}
          columns={MITIGATION_COLUMNS}
          empty="No mitigations."
        />
      </Section>
      <Section n={6} title="Significant milestones">
        <Table
          rows={sections.milestones}
          columns={MILESTONE_COLUMNS}
          empty="No significant milestones in the window."
        />
      </Section>
      <Section n={7} title="Upcoming tasks">
        <Table
          rows={sections.tasks}
          columns={TASK_COLUMNS}
          empty="No tasks due next month."
        />
      </Section>
    </main>
  );
};
