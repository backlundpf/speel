import {
  Entity,
  SpeelEntity,
  Key,
  TextField,
  NoteField,
  NumberField,
  ChoiceField,
  ManyToOne,
} from "@speel/core";
import type { FieldContext } from "@speel/core";
import { Project } from "./Project";
import {
  MONTH_KEY,
  RAG_VALUES,
  STATUS_STATES,
  isSubmittedState,
  type Rag,
  type StatusState,
} from "./statusValues";

/** Required only to submit: a draft may leave it blank. */
const toSubmit = (c: FieldContext<ProjectStatus>): boolean =>
  isSubmittedState(c.values.State);

/**
 * A project's status for one month: one per project per month (the app checks before it
 * creates one). Health reads the latest submitted one; the monthly report collects and locks
 * them.
 */
@Entity({ list: "ProjectStatuses" })
export class ProjectStatus extends SpeelEntity {
  @Key public Id?: number = undefined;

  // "<Project> — <YYYY-MM>", set by Start, so the list reads well in SharePoint. No form shows it.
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
    options: [...RAG_VALUES],
    radioButtons: true,
    displayName: "RAG",
    required: toSubmit,
  })
  public Rag: Rag | null = null;

  @NumberField({
    min: 0,
    max: 100,
    decimalPlaces: 0,
    displayName: "% complete",
  })
  public PercentComplete: number | null = null;

  @TextField({
    maxLength: 255,
    displayName: "Key update",
    required: toSubmit,
  })
  public KeyUpdate: string | null = null;

  @NoteField({ displayName: "Progress this month" })
  public Progress: string | null = null;

  @NoteField({ displayName: "Issues / blockers" })
  public Issues: string | null = null;

  @NoteField({ displayName: "Next steps" })
  public NextSteps: string | null = null;

  // The status's buttons set this; no form shows it. Locked is set only by the monthly report.
  // Default set here, not by `defaultValue`, which nothing applies yet (backlundpf/speel#142).
  @ChoiceField({
    options: [...STATUS_STATES],
    required: true,
    displayName: "State",
  })
  public State: StatusState | null = "Draft";

  @ManyToOne(() => Project, {
    foreignKey: "ProjectId",
    displayName: "Project",
    required: true,
  })
  public Project: Project | null = null;
  public ProjectId: number | null = null;
}
