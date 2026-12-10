// Pure: who has submitted for a month.
import { isOpenProject } from "../projects/openProjects";
import { monthState } from "../status/statusRules";
import type { ReportInput } from "./reportTypes";

export interface ProgressRow {
  projectId: number;
  title: string;
  state: "Submitted" | "Locked" | "Draft" | "None";
}

/** Each open project, by title, with how its status for `month` stands. */
export function submissionProgress(
  input: Pick<ReportInput, "projects" | "statuses">,
  month: string,
): {
  rows: ProgressRow[];
  submitted: number;
  total: number;
  missing: string[];
} {
  const rows: ProgressRow[] = input.projects
    .filter((p) => p.Id !== undefined && isOpenProject(p.Status))
    .map((p) => ({
      projectId: p.Id!,
      title: p.Title ?? "(Untitled project)",
      state: monthState(
        input.statuses.filter((s) => s.ProjectId === p.Id),
        month,
      ),
    }))
    .sort((a, b) => a.title.localeCompare(b.title));
  const isIn = (r: ProgressRow): boolean =>
    r.state === "Submitted" || r.state === "Locked";
  return {
    rows,
    submitted: rows.filter(isIn).length,
    total: rows.length,
    missing: rows.filter((r) => !isIn(r)).map((r) => r.title),
  };
}
