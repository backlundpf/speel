import * as React from "react";
import {
  SpeelForm,
  useOverlays,
  useSpeelContext,
  useSpeelUI,
} from "@speel/react";
import type { Project } from "../../entities/Project";
import type { ProjectStatus } from "../../entities/ProjectStatus";
import { Tasks } from "../../entities/Tasks";
import { Milestone } from "../../entities/Milestone";
import { Risk } from "../../entities/Risk";
import { useAppRoute } from "../useAppRoute";
import { dueState } from "../projects/health";
import { errMsg } from "../shared/errors";
import { hrefWith } from "../shared/href";
import { filledFields } from "../shared/fields";
import { shortDate } from "../shared/dates";
import { Card } from "../shared/Card";
import { HealthBadge } from "../shared/HealthBadge";
import { PersonaName } from "../shared/PersonaName";
import { nextMilestones, progressOf } from "./overview";
import { rating, riskId, topRisks } from "../risks/rating";
import { RatingBadge } from "../risks/RatingBadge";
import { RagBadge } from "../status/RagBadge";
import { monthName } from "../status/months";

/** What Details shows, when recorded. Title, Status, Owner, Due, Priority and Program are
 *  in the header; Objective and Description in About; Reviewers in Team. */
const DETAIL_FIELDS = ["StartDate", "Budget", "Tags", "RepoUrl", "IsPublic"];

/**
 * A project at a glance: what it is for, what else is recorded, how far its tasks have
 * got, what is due next, and who is on it. Read-only — the header's Edit project changes it.
 */
export const OverviewTab: React.FC<{
  project: Project;
  /** Bumped when the project is saved elsewhere, so Details re-reads it. */
  version: number;
  /** The latest submitted status: null with none, undefined while loading, "failed" when the
   *  statuses could not load. */
  latest: ProjectStatus | null | undefined | "failed";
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

  const today = new Date();
  const details = filledFields(project, DETAIL_FIELDS);
  const progress = tasks && progressOf(tasks);
  const next = milestones && nextMilestones(milestones);
  const top = risks && topRisks(risks);
  const toBoard = (): void => navigate({ tab: "tasks" });

  return (
    <div data-feature="workspace.overview" className="pt-grid2">
      <div className="pt-stack">
        <Card title="About">
          {project.Objective?.trim() ? (
            <>
              <div className="pt-meta">Objective</div>
              <p className="pt-prose">{project.Objective}</p>
            </>
          ) : (
            <p className="pt-meta pt-prose">No objective yet.</p>
          )}
          {project.Description?.trim() && (
            <>
              <div className="pt-meta pt-gap-top">Description</div>
              <p className="pt-prose">{project.Description}</p>
            </>
          )}
        </Card>
        <Card title="Details">
          {details.length > 0 ? (
            <SpeelForm
              key={`${version}:${details.join()}`}
              entity={project}
              mode="view"
              allowEdit={false}
              fields={details}
            />
          ) : (
            <p className="pt-meta pt-prose">Nothing more recorded.</p>
          )}
        </Card>
      </div>
      <div className="pt-stack">
        <div data-feature="overview.latestStatus">
          <Card
            title="Latest status"
            actions={
              <ui.Link
                href={hrefWith({ tab: "status" })}
                text="Open status"
                onClick={() => navigate({ tab: "status" })}
              />
            }
          >
            {latest === undefined ? (
              <ui.Spinner label="Loading status…" />
            ) : latest === "failed" ? (
              <p className="pt-meta">Could not load statuses.</p>
            ) : latest === null ? (
              <p className="pt-meta">No status submitted yet.</p>
            ) : (
              <div className="pt-list">
                <div className="pt-list-row">
                  <RagBadge rag={latest.Rag} />
                  <span className="pt-meta">
                    {latest.Month ? monthName(latest.Month, today) : ""}
                  </span>
                </div>
                {latest.KeyUpdate?.trim() && (
                  <p className="pt-prose">{latest.KeyUpdate}</p>
                )}
              </div>
            )}
          </Card>
        </div>
        <Card title="Progress">
          {!progress ? (
            <ui.Spinner label="Loading tasks…" />
          ) : progress.total === 0 ? (
            <p className="pt-meta">No tasks yet.</p>
          ) : (
            <>
              <ui.ProgressBar
                label={`${progress.done} of ${progress.total} tasks done`}
                value={progress.total ? progress.done / progress.total : 0}
              />
              <ul className="pt-counts">
                {progress.byStatus.map(({ status, count }) => (
                  <li key={status}>
                    <ui.Link
                      href={hrefWith({ tab: "tasks", tasks: null })}
                      text={`${status} (${count})`}
                      onClick={toBoard}
                    />
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
        <Card title="Next milestones">
          {!next ? (
            <ui.Spinner label="Loading milestones…" />
          ) : next.length === 0 ? (
            <p className="pt-meta">No milestones coming up.</p>
          ) : (
            <ul className="pt-list">
              {next.map((m) => {
                const when = m.ForecastDate ?? m.PlannedDate;
                return (
                  <li key={m.Id} className="pt-list-row">
                    <span className="pt-grow">{m.Title}</span>
                    <span className="pt-meta">
                      {when ? shortDate(when, today) : "No date"}
                    </span>
                    <HealthBadge health={dueState(when, false, today)} />
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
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
        <Card title="Team">
          <ul className="pt-list">
            <li>
              <PersonaName
                person={project.Owner}
                size={32}
                secondaryText="Owner"
                empty="No owner yet"
              />
            </li>
            {(project.Reviewers ?? []).map((r) => (
              <li key={r.Id}>
                <PersonaName person={r} size={32} secondaryText="Reviewer" />
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
};
