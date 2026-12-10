// Plain data, no speel imports: app logic and its unit tests read these without loading the
// entity model.

/** A monthly report's states. A month with no report is open (or, once past, not finalised). */
export const REPORT_STATES = ["Finalising", "Finalised", "Reopened"] as const;
export type ReportState = (typeof REPORT_STATES)[number];

/** The most characters one stored section column may hold, as JSON. A SharePoint note column
 *  stops near 64k; this leaves headroom. */
export const REPORT_COLUMN_BUDGET = 60_000;
