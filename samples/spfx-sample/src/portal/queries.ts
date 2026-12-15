import { or, type IQuery } from "@speel/core";
import type { ProjectStatus } from "../entities/ProjectStatus";

/** Only submitted or locked statuses: a draft is never the customer's, even one whose
 *  permissions went wrong. */
export function reportedOnly(q: IQuery<ProjectStatus>): IQuery<ProjectStatus> {
  return q.where((s) => or(s.State.eq("Submitted"), s.State.eq("Locked")));
}
