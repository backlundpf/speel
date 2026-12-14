import {
  Entity,
  SpeelEntity,
  Key,
  TextField,
  ChoiceField,
  DateTimeField,
  ManyToOne,
  OneToMany,
  JsonField,
  MultiJsonField,
} from "@speel/core";
import { Principal } from "@speel/identity";
import { MONTH_KEY } from "./statusValues";
import { REPORT_STATES, type ReportState } from "./reportValues";
import {
  ReportMilestoneRow,
  ReportMitigationRow,
  ReportRiskRow,
  ReportSummary,
  ReportTaskRow,
} from "./reportShapes";
import { ReportProject } from "./ReportProject";

/**
 * A month's management pack, once finalised: one per month. Its table sections are frozen
 * here, one JSON column each; each open project's row and page is a ReportProject. Finalise
 * writes Finalising first, so a half-done finalise is never mistaken for a final one.
 */
@Entity({ list: "MonthlyReports" })
export class MonthlyReport extends SpeelEntity {
  @Key public Id?: number = undefined;

  // "Report <YYYY-MM>", so the list reads well in SharePoint.
  @TextField({ required: true, maxLength: 255, displayName: "Title" })
  public Title: string | null = null;

  @TextField({
    required: true,
    maxLength: 7,
    displayName: "Month",
    validations: [
      {
        validate: (c) =>
          c.value === null ||
          c.value === undefined ||
          MONTH_KEY.test(String(c.value)),
        message: "Month must read YYYY-MM.",
      },
    ],
  })
  public Month: string | null = null;

  @ChoiceField({
    options: [...REPORT_STATES],
    required: true,
    displayName: "State",
  })
  public State: ReportState | null = null;

  @ManyToOne(() => Principal, {
    foreignKey: "FinalisedById",
    displayName: "Finalised by",
  })
  public FinalisedBy: Principal | null = null;
  public FinalisedById: number | null = null;

  @DateTimeField({ displayName: "Finalised at" })
  public FinalisedAt: Date | null = null;

  @JsonField({ of: () => ReportSummary, displayName: "Executive summary" })
  public Summary: ReportSummary | null = null;

  @MultiJsonField({ of: () => ReportRiskRow, displayName: "Risk register" })
  public Risks: ReportRiskRow[] | null = null;

  @MultiJsonField({
    of: () => ReportMitigationRow,
    displayName: "Mitigation strategies",
  })
  public Mitigations: ReportMitigationRow[] | null = null;

  @MultiJsonField({
    of: () => ReportMilestoneRow,
    displayName: "Significant milestones",
  })
  public Milestones: ReportMilestoneRow[] | null = null;

  @MultiJsonField({ of: () => ReportTaskRow, displayName: "Upcoming tasks" })
  public Tasks: ReportTaskRow[] | null = null;

  // inverse collection; FK lives on ReportProject (the child)
  @OneToMany(() => ReportProject, { inverse: (e) => e.Report })
  public Entries: ReportProject[] | null = null;
}
