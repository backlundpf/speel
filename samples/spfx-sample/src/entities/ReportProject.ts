import {
  Entity,
  SpeelEntity,
  Key,
  TextField,
  NumberField,
  ManyToOne,
  JsonField,
} from "@speel/core";
import { MonthlyReport } from "./MonthlyReport";
import { ReportProjectEntry } from "./reportShapes";

/**
 * One open project in a finalised month: its section-2 row and section-3 page, frozen. The
 * project is a plain number, not a lookup, so deleting the project leaves the report whole.
 */
@Entity({ list: "ReportProjects" })
export class ReportProject extends SpeelEntity {
  @Key public Id?: number = undefined;

  // The project's title as it stood, so the list reads well in SharePoint.
  @TextField({ required: true, maxLength: 255, displayName: "Title" })
  public Title: string | null = null;

  @NumberField({ decimalPlaces: 0, displayName: "Project ID" })
  public ProjectId: number | null = null;

  @ManyToOne(() => MonthlyReport, {
    inverse: (r) => r.Entries,
    foreignKey: "ReportId",
    displayName: "Report",
    required: true,
  })
  public Report: MonthlyReport | null = null;
  public ReportId: number | null = null;

  @JsonField({ of: () => ReportProjectEntry, displayName: "Entry" })
  public Entry: ReportProjectEntry | null = null;
}
