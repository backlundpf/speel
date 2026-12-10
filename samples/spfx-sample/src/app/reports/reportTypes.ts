// Types only, no speel imports: the monthly report as the builder makes it and the screen,
// the store and the print layout read it.
import type { RatedRow } from "../risks/rating";
import type { StatusRow } from "../status/statusRules";

/** A risk's rating against the previous finalised month. "—" when there is none. */
export type Trend = "Up" | "Down" | "Same" | "New" | "—";

/** Section 1, Executive summary. On track / at risk / off track count Green / Yellow / Red. */
export interface ReportSummaryData {
  Version: number;
  GeneratedAt: Date;
  ActiveProjects: number;
  OnTrack: number;
  AtRisk: number;
  OffTrack: number;
  NoStatus: number;
  OpenHighRisks: number;
  MilestonesCompleted: number;
}

/** One open project: its section-2 row and its section-3 page. Without a submitted status the
 *  text reads "No status submitted", and RAG and % complete are empty. */
export interface ReportProjectData {
  ProjectId: number;
  Title: string;
  Owner: string | null;
  Rag: string | null;
  PercentComplete: number | null;
  KeyUpdate: string;
  Objective: string | null;
  Progress: string;
  Issues: string;
  NextSteps: string;
  Submitted: boolean;
}

/** Section 4, Risk register. */
export interface ReportRiskData {
  RiskId: string;
  Title: string | null;
  Description: string | null;
  Project: string | null;
  Likelihood: string | null;
  Impact: string | null;
  Score: number | null;
  Rating: string | null;
  Owner: string | null;
  Trend: Trend;
  State: "Open" | "Closed";
}

/** Section 5, Mitigation strategies. Status is the mitigation's state as of the month. */
export interface ReportMitigationData {
  RiskId: string;
  Strategy: string | null;
  ActionPlan: string | null;
  Owner: string | null;
  DueDate: Date | null;
  Status: string;
}

/** Section 6, Significant milestones. Status is Complete, Overdue, or the milestone's own. */
export interface ReportMilestoneData {
  Title: string | null;
  Project: string | null;
  PlannedDate: Date | null;
  ActualOrForecast: Date | null;
  Status: string;
}

/** Section 7, Upcoming tasks (due next month). */
export interface ReportTaskData {
  Title: string | null;
  Project: string | null;
  AssignedTo: string | null;
  DueDate: Date | null;
  Status: string | null;
}

/** A month's pack: what the preview shows, finalise stores, and print renders. */
export interface ReportSnapshot {
  version: 1;
  month: string;
  generatedAt: Date;
  sections: {
    summary: ReportSummaryData;
    projects: ReportProjectData[];
    risks: ReportRiskData[];
    mitigations: ReportMitigationData[];
    milestones: ReportMilestoneData[];
    tasks: ReportTaskData[];
  };
}

/** The previous finalised month's risks, for trend; null with none. */
export type PreviousReport = {
  sections: { risks: readonly Pick<ReportRiskData, "RiskId" | "Score">[] };
} | null;

type Person = { Title?: string | null } | null;

/** The rows the builder reads: structural, so loaded entities pass as they are. */
export interface ReportInput {
  /** The clock: the builder never reads one of its own. */
  now: Date;
  projects: readonly {
    Id?: number;
    Title: string | null;
    Status: string | null;
    Objective: string | null;
    Owner: Person;
  }[];
  statuses: readonly (StatusRow & { Progress?: string | null })[];
  risks: readonly (RatedRow & {
    Title: string | null;
    Description: string | null;
    IsOpen: boolean | null;
    ClosedDate: Date | null;
    ProjectId: number | null;
    Owner: Person;
  })[];
  mitigations: readonly {
    RiskId: number | null;
    Strategy: string | null;
    ActionPlan: string | null;
    Owner: Person;
    DueDate: Date | null;
    Status: string | null;
  }[];
  milestones: readonly {
    Title: string | null;
    ProjectId: number | null;
    Status: string | null;
    PlannedDate: Date | null;
    ForecastDate: Date | null;
    ActualDate: Date | null;
    Significant: boolean | null;
  }[];
  tasks: readonly {
    Title: string | null;
    ProjectId: number | null;
    Status: string | null;
    DueDate: Date | null;
    AssignedTo: Person;
  }[];
}
