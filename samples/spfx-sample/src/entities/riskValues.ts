// Plain data, no speel imports: app logic and its unit tests read these without loading the
// entity model.

/** A risk's likelihood and impact, highest first. */
export const RISK_LEVELS = ["High", "Medium", "Low"] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

/** The strategies a mitigation offers; a written-in one is allowed too. */
export const MITIGATION_STRATEGIES = [
  "Avoid",
  "Reduce",
  "Transfer",
  "Accept",
] as const;

/** A mitigation's stored statuses. "Overdue" is shown, never stored. */
export const MITIGATION_STATUSES = [
  "Not started",
  "In progress",
  "Done",
] as const;
export type MitigationStatus = (typeof MITIGATION_STATUSES)[number];
