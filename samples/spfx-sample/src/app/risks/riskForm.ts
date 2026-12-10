import type { FormSection } from "@speel/react";
import type { Risk } from "../../entities/Risk";
import { RISK_LEVELS } from "../../entities/riskValues";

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

/** The fields a risk must hold to be saved at all — required on the form. */
type RequiredRiskField = "Title" | "Likelihood" | "Impact";

/**
 * The required fields `risk` holds no valid value for: a risk edited outside the app. The Close
 * form asks for these alongside the closed date, since the save checks the whole risk and would
 * otherwise refuse over a field the form does not show.
 */
export function missingRequired(risk: Risk): RequiredRiskField[] {
  const isLevel = (v: unknown): boolean =>
    (RISK_LEVELS as readonly unknown[]).includes(v);
  return [
    ...(risk.Title?.trim() ? [] : (["Title"] as const)),
    ...(isLevel(risk.Likelihood) ? [] : (["Likelihood"] as const)),
    ...(isLevel(risk.Impact) ? [] : (["Impact"] as const)),
  ];
}
