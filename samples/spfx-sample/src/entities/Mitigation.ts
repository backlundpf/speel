import {
  Entity,
  SpeelEntity,
  Key,
  NoteField,
  ChoiceField,
  DateTimeField,
  ManyToOne,
} from "@speel/core";
import { Principal } from "@speel/identity";
import { Risk } from "./Risk";
import {
  MITIGATION_STATUSES,
  MITIGATION_STRATEGIES,
  type MitigationStatus,
} from "./riskValues";

/** What is being done about a risk. "Overdue" is computed in the app, never stored. */
@Entity({ list: "Mitigations" })
export class Mitigation extends SpeelEntity {
  @Key public Id?: number = undefined;

  // Four defaults plus a written-in strategy (fill-in choice), so the value is any string.
  @ChoiceField<string>({
    options: [...MITIGATION_STRATEGIES],
    fillIn: true,
    radioButtons: true,
    required: true,
    displayName: "Strategy",
  })
  public Strategy: string | null = null;

  @NoteField({ required: true, displayName: "Action plan" })
  public ActionPlan: string | null = null;

  @ManyToOne(() => Principal, { foreignKey: "OwnerId", displayName: "Owner" })
  public Owner: Principal | null = null;
  public OwnerId: number | null = null;

  @DateTimeField({ displayFormat: "DateOnly", displayName: "Due date" })
  public DueDate: Date | null = null;

  // Default set here, not by `defaultValue`, which nothing applies yet (backlundpf/speel#142).
  @ChoiceField({
    options: [...MITIGATION_STATUSES],
    required: true,
    displayName: "Status",
  })
  public Status: MitigationStatus | null = "Not started";

  // many-to-one back to Risk; FK on self (RiskId). Inverse of Risk.Mitigations.
  @ManyToOne(() => Risk, {
    inverse: (r) => r.Mitigations,
    foreignKey: "RiskId",
    displayName: "Risk",
    required: true,
  })
  public Risk: Risk | null = null;
  public RiskId: number | null = null;
}
