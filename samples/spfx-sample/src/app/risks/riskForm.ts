import type { FormSection } from "@speel/react";
import type { Risk } from "../../entities/Risk";

/** The risk form — create, edit and view. The project is implied; Open and Closed date are
 *  set by Close and Reopen, never typed. */
export const RISK_SECTIONS: FormSection[] = [
  {
    title: "Risk",
    fields: ["Title", "Description", "Likelihood", "Impact", "Owner"],
  },
];

/** The form for `risk`: a closed risk also shows its closed date, which stays editable. */
export function riskFormSections(risk: Risk): FormSection[] {
  if (risk.IsOpen !== false) return RISK_SECTIONS;
  return RISK_SECTIONS.map((s) => ({
    ...s,
    fields: [...s.fields, "ClosedDate"],
  }));
}

/** The mitigation form — create, edit and view. The risk is implied. */
export const MITIGATION_SECTIONS: FormSection[] = [
  {
    title: "Mitigation",
    fields: ["Strategy", "ActionPlan", "Owner", "DueDate", "Status"],
  },
];
