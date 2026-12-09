import {
  Entity,
  SpeelEntity,
  Key,
  TextField,
  ChoiceField,
  DateTimeField,
  BooleanField,
  ManyToOne,
} from "@speel/core";
import type { FieldContext } from "@speel/core";
import { Project } from "./Project";

export const MILESTONE_STATUSES = [
  "Planned",
  "On Track",
  "At Risk",
  "Complete",
] as const;
export type MilestoneStatus = (typeof MILESTONE_STATUSES)[number];

/** A dated checkpoint on a project. Significant ones go into the monthly report. */
@Entity({ list: "Milestones" })
export class Milestone extends SpeelEntity {
  @Key public Id?: number = undefined;

  @TextField({ required: true, maxLength: 120, displayName: "Milestone" })
  public Title: string | null = null;

  @ChoiceField({
    options: [...MILESTONE_STATUSES],
    required: true,
    displayName: "Status",
  })
  public Status: MilestoneStatus | null = null;

  @DateTimeField({
    required: true,
    displayFormat: "DateOnly",
    displayName: "Planned date",
  })
  public PlannedDate: Date | null = null;

  @DateTimeField({ displayFormat: "DateOnly", displayName: "Forecast date" })
  public ForecastDate: Date | null = null;

  // A completed milestone records when it was actually reached.
  @DateTimeField({
    displayFormat: "DateOnly",
    displayName: "Actual date",
    required: (c: FieldContext<Milestone>) => c.values.Status === "Complete",
  })
  public ActualDate: Date | null = null;

  @BooleanField({ displayName: "Significant (reported)" })
  public Significant: boolean | null = null;

  @ManyToOne(() => Project, {
    foreignKey: "ProjectId",
    displayName: "Project",
    required: true,
  })
  public Project: Project | null = null;
  public ProjectId: number | null = null;
}
