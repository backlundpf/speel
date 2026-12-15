import * as React from "react";
import { useOverlays, useSpeelContext, useSpeelUI } from "@speel/react";
import type { Project } from "../../entities/Project";
import { Tasks } from "../../entities/Tasks";
import { Milestone } from "../../entities/Milestone";
import { Risk } from "../../entities/Risk";
import { useAppRoute } from "../useAppRoute";
import { errMsg } from "../shared/errors";
import { hrefWith } from "../shared/href";
import { Card } from "../shared/Card";
import {
  OverviewCards,
  type LatestStatus,
} from "../shared/overview/OverviewCards";
import { rating, riskId, topRisks } from "../risks/rating";
import { RatingBadge } from "../risks/RatingBadge";

/**
 * A project at a glance: what it is for, what else is recorded, how far its tasks have
 * got, what is due next, its top risks, and who is on it. Read-only — the header's Edit
 * project changes it.
 */
export const OverviewTab: React.FC<{
  project: Project;
  /** Bumped when the project is saved elsewhere, so Details re-reads it. */
  version: number;
  /** The latest submitted status: null with none, undefined while loading, "failed" when the
   *  statuses could not load. */
  latest: LatestStatus;
}> = ({ project, version, latest }) => {
  const ui = useSpeelUI();
  const db = useSpeelContext();
  const { toast } = useOverlays();
  const [, navigate] = useAppRoute();
  const [tasks, setTasks] = React.useState<Tasks[] | null>(null);
  const [milestones, setMilestones] = React.useState<Milestone[] | null>(null);
  const [risks, setRisks] = React.useState<Risk[] | null>(null);
  const projectId = project.Id ?? 0;

  React.useEffect(() => {
    let live = true;
    Promise.all([
      db
        .set(Tasks)
        .where((t) => t.ProjectId.eq(projectId))
        .toArrayAsync(),
      db
        .set(Milestone)
        .where((m) => m.ProjectId.eq(projectId))
        .toArrayAsync(),
      db
        .set(Risk)
        .where((r) => r.ProjectId.eq(projectId))
        .toArrayAsync(),
    ])
      .then(([t, m, r]) => {
        if (!live) return;
        setTasks(t);
        setMilestones(m);
        setRisks(r);
      })
      .catch((e) => {
        if (live)
          toast.error(errMsg(e), { title: "Could not load the summary" });
      });
    return () => {
      live = false;
    };
  }, [db, projectId]);

  const top = risks && topRisks(risks);

  return (
    <OverviewCards
      project={project}
      version={version}
      tasks={tasks}
      milestones={milestones}
      latest={latest}
      onOpenStatus={() => navigate({ tab: "status" })}
      onOpenTasks={() => navigate({ tab: "tasks" })}
      extra={
        <div data-feature="overview.topRisks">
          <Card
            title="Top risks"
            actions={
              <ui.Link
                href={hrefWith({ tab: "risks", risks: null })}
                text="All risks"
                onClick={() => navigate({ tab: "risks" })}
              />
            }
          >
            {!top ? (
              <ui.Spinner label="Loading risks…" />
            ) : top.length === 0 ? (
              <p className="pt-meta">No open risks.</p>
            ) : (
              <ul className="pt-list">
                {top.map((r) => (
                  <li key={r.Id} className="pt-list-row">
                    <span className="pt-meta">{riskId(r.Id ?? 0)}</span>
                    <span className="pt-grow">{r.Title}</span>
                    <RatingBadge rating={rating(r.Likelihood, r.Impact)} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      }
    />
  );
};
