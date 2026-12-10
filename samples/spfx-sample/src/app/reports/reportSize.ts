// Pure: whether a month's pack fits the columns it is stored in.
import { REPORT_COLUMN_BUDGET } from "../../entities/reportValues";
import type { ReportSnapshot } from "./reportTypes";
import { reportColumns } from "./storedSnapshot";

export interface OversizedColumn {
  section: string;
  length: number;
}

const SECTION_OF = {
  Summary: "Executive summary",
  Risks: "Risk register",
  Mitigations: "Mitigation strategies",
  Milestones: "Significant milestones",
  Tasks: "Upcoming tasks",
} as const;

/** The first stored column over budget — the section columns, then each project's entry — or
 *  null when the whole pack fits. Length is the JSON the column would hold. */
export function checkReportSize(
  s: ReportSnapshot,
  budget: number = REPORT_COLUMN_BUDGET,
): OversizedColumn | null {
  const columns = reportColumns(s);
  for (const key of Object.keys(SECTION_OF) as (keyof typeof SECTION_OF)[]) {
    const length = JSON.stringify(columns[key]).length;
    if (length > budget) return { section: SECTION_OF[key], length };
  }
  for (const p of s.sections.projects) {
    const length = JSON.stringify(p).length;
    if (length > budget)
      return { section: `Project detail: ${p.Title}`, length };
  }
  return null;
}

const n = (v: number): string => v.toLocaleString("en-US");

export const oversizedMessage = (o: OversizedColumn): string =>
  `${o.section} is too large to store (${n(o.length)} characters; the limit is ${n(REPORT_COLUMN_BUDGET)}). Nothing was finalised.`;
