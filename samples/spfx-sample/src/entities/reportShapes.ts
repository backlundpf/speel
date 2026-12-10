import {
  JsonShape,
  TextField,
  NumberField,
  DateTimeField,
  BooleanField,
} from "@speel/core";
import type {
  ReportMilestoneData,
  ReportMitigationData,
  ReportProjectData,
  ReportRiskData,
  ReportSummaryData,
  ReportTaskData,
  Trend,
} from "../app/reports/reportTypes";

// The frozen sections of a monthly report, stored as JSON inside a report's columns. Each
// holds display values (names as text, the rating as score and band), so a finalised month
// never reads a live row. Display names are the pack's column headers.

/** Section 1, Executive summary. */
@JsonShape()
export class ReportSummary implements ReportSummaryData {
  @NumberField({ decimalPlaces: 0, displayName: "Version" })
  public Version!: number;
  @DateTimeField({ displayName: "Generated" })
  public GeneratedAt!: Date;
  @NumberField({ decimalPlaces: 0, displayName: "Active projects" })
  public ActiveProjects!: number;
  @NumberField({ decimalPlaces: 0, displayName: "On track" })
  public OnTrack!: number;
  @NumberField({ decimalPlaces: 0, displayName: "At risk" })
  public AtRisk!: number;
  @NumberField({ decimalPlaces: 0, displayName: "Off track" })
  public OffTrack!: number;
  @NumberField({ decimalPlaces: 0, displayName: "No status" })
  public NoStatus!: number;
  @NumberField({ decimalPlaces: 0, displayName: "Open high risks" })
  public OpenHighRisks!: number;
  @NumberField({ decimalPlaces: 0, displayName: "Milestones completed" })
  public MilestonesCompleted!: number;
}

/** One open project: its section-2 row and section-3 page. */
@JsonShape()
export class ReportProjectEntry implements ReportProjectData {
  @NumberField({ decimalPlaces: 0, displayName: "Project ID" })
  public ProjectId!: number;
  @TextField({ displayName: "Project" })
  public Title!: string;
  @TextField({ displayName: "Owner" })
  public Owner!: string | null;
  @TextField({ displayName: "Status" })
  public Rag!: string | null;
  @NumberField({ decimalPlaces: 0, displayName: "% Complete" })
  public PercentComplete!: number | null;
  @TextField({ displayName: "Key Update" })
  public KeyUpdate!: string;
  @TextField({ displayName: "Objective" })
  public Objective!: string | null;
  @TextField({ displayName: "Progress This Month" })
  public Progress!: string;
  @TextField({ displayName: "Issues/Blockers" })
  public Issues!: string;
  @TextField({ displayName: "Next Steps" })
  public NextSteps!: string;
  @BooleanField({ displayName: "Submitted" })
  public Submitted!: boolean;
}

/** Section 4, Risk register. */
@JsonShape()
export class ReportRiskRow implements ReportRiskData {
  @TextField({ displayName: "ID" })
  public RiskId!: string;
  @TextField({ displayName: "Risk" })
  public Title!: string | null;
  @TextField({ displayName: "Description" })
  public Description!: string | null;
  @TextField({ displayName: "Project" })
  public Project!: string | null;
  @TextField({ displayName: "Likelihood" })
  public Likelihood!: string | null;
  @TextField({ displayName: "Impact" })
  public Impact!: string | null;
  @NumberField({ decimalPlaces: 0, displayName: "Score" })
  public Score!: number | null;
  @TextField({ displayName: "Rating" })
  public Rating!: string | null;
  @TextField({ displayName: "Owner" })
  public Owner!: string | null;
  @TextField({ displayName: "Trend" })
  public Trend!: Trend;
  @TextField({ displayName: "Status" })
  public State!: "Open" | "Closed";
}

/** Section 5, Mitigation strategies. */
@JsonShape()
export class ReportMitigationRow implements ReportMitigationData {
  @TextField({ displayName: "Risk ID" })
  public RiskId!: string;
  @TextField({ displayName: "Strategy" })
  public Strategy!: string | null;
  @TextField({ displayName: "Action Plan" })
  public ActionPlan!: string | null;
  @TextField({ displayName: "Owner" })
  public Owner!: string | null;
  @DateTimeField({ displayFormat: "DateOnly", displayName: "Due Date" })
  public DueDate!: Date | null;
  @TextField({ displayName: "Status" })
  public Status!: string;
}

/** Section 6, Significant milestones. */
@JsonShape()
export class ReportMilestoneRow implements ReportMilestoneData {
  @TextField({ displayName: "Milestone" })
  public Title!: string | null;
  @TextField({ displayName: "Project" })
  public Project!: string | null;
  @DateTimeField({ displayFormat: "DateOnly", displayName: "Planned Date" })
  public PlannedDate!: Date | null;
  @DateTimeField({ displayFormat: "DateOnly", displayName: "Actual/Forecast" })
  public ActualOrForecast!: Date | null;
  @TextField({ displayName: "Status" })
  public Status!: string;
}

/** Section 7, Upcoming tasks. */
@JsonShape()
export class ReportTaskRow implements ReportTaskData {
  @TextField({ displayName: "Task" })
  public Title!: string | null;
  @TextField({ displayName: "Project" })
  public Project!: string | null;
  @TextField({ displayName: "Assigned to" })
  public AssignedTo!: string | null;
  @DateTimeField({ displayFormat: "DateOnly", displayName: "Due Date" })
  public DueDate!: Date | null;
  @TextField({ displayName: "Status" })
  public Status!: string | null;
}
