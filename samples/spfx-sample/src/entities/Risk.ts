import {
  Entity,
  SpeelEntity,
  Key,
  TextField,
  NoteField,
  ChoiceField,
  DateTimeField,
  BooleanField,
  ManyToOne,
  OneToMany,
} from "@speel/core";
import type { FieldContext } from "@speel/core";
import { Principal } from "@speel/identity";
import { Project } from "./Project";
import { Mitigation } from "./Mitigation";
import { RISK_LEVELS, type RiskLevel } from "./riskValues";

/**
 * Something that could go wrong on a project. Its rating (Likelihood × Impact) and its ID
 * (R-nn, from the item id) are computed in the app, never stored. Internal only.
 */
@Entity({ list: "Risks" })
export class Risk extends SpeelEntity {
  @Key public Id?: number = undefined;

  @TextField({ required: true, maxLength: 120, displayName: "Title" })
  public Title: string | null = null;

  @NoteField({ displayName: "Description" })
  public Description: string | null = null;

  @ChoiceField({
    options: [...RISK_LEVELS],
    radioButtons: true,
    required: true,
    displayName: "Likelihood",
  })
  public Likelihood: RiskLevel | null = null;

  @ChoiceField({
    options: [...RISK_LEVELS],
    radioButtons: true,
    required: true,
    displayName: "Impact",
  })
  public Impact: RiskLevel | null = null;

  @ManyToOne(() => Principal, { foreignKey: "OwnerId", displayName: "Owner" })
  public Owner: Principal | null = null;
  public OwnerId: number | null = null;

  // Close and Reopen set this; no form edits it.
  // Default set here, not by `defaultValue`, which nothing applies yet (backlundpf/speel#142).
  @BooleanField({ displayName: "Open" })
  public IsOpen: boolean | null = true;

  // A closed risk records when; the report needs "closed during the month".
  @DateTimeField({
    displayFormat: "DateOnly",
    displayName: "Closed date",
    required: (c: FieldContext<Risk>) => c.values.IsOpen === false,
  })
  public ClosedDate: Date | null = null;

  @ManyToOne(() => Project, {
    foreignKey: "ProjectId",
    displayName: "Project",
    required: true,
  })
  public Project: Project | null = null;
  public ProjectId: number | null = null;

  // inverse collection; FK lives on Mitigation (the child)
  @OneToMany(() => Mitigation, { inverse: (m) => m.Risk })
  public Mitigations: Mitigation[] | null = null;
}
