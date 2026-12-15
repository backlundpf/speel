import * as React from "react";
import { withoutFields } from "../omitFields";
import { SpeelForm, useSpeelUI } from "@speel/react";
import type { Project } from "../../../entities/Project";
import type { ProjectStatus } from "../../../entities/ProjectStatus";
import type { Tasks } from "../../../entities/Tasks";
import type { Milestone } from "../../../entities/Milestone";
import { dueState } from "../../projects/health";
import { hrefWith } from "../href";
import { filledFields } from "../fields";
import { shortDate } from "../dates";
import { Card } from "../Card";
import { HealthBadge } from "../HealthBadge";
import { PersonaName } from "../PersonaName";
import { nextMilestones, progressOf } from "../../workspace/overview";
import { RagBadge } from "../../status/RagBadge";
import { monthName } from "../../status/months";

/** What Details shows, when recorded. Title, Status, Owner, Due, Priority and Program are
 *  in the header; Objective and Description in About; Reviewers in Team. */
const DETAIL_FIELDS = ["StartDate", "Budget", "Tags", "RepoUrl", "IsPublic"];

/** What the project is for. */
export const AboutCard: React.FC<{ project: Project }> = ({ project }) => (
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
);

/** What else is recorded, read-only. */
export const DetailsCard: React.FC<{
  project: Project;
  /** Bumped when the project is saved elsewhere, so Details re-reads it. */
  version: number;
  /** Fields this host never shows. */
  omitFields?: readonly string[];
}> = ({ project, version, omitFields }) => {
  const details = filledFields(
    project,
    withoutFields(DETAIL_FIELDS, omitFields),
  );
  return (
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
  );
};

/** The latest submitted status: null with none, undefined while loading, "failed" when the
 *  statuses could not load. */
export type LatestStatus = ProjectStatus | null | undefined | "failed";

/** The project's latest submitted status, linking to the Status section. */
export const LatestStatusCard: React.FC<{
  latest: LatestStatus;
  onOpenStatus: () => void;
}> = ({ latest, onOpenStatus }) => {
  const ui = useSpeelUI();
  const today = new Date();
  return (
    <div data-feature="overview.latestStatus">
      <Card
        title="Latest status"
        actions={
          <ui.Link
            href={hrefWith({ tab: "status" })}
            text="Open status"
            onClick={onOpenStatus}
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
  );
};

/** How far the tasks have got; each status links to the tasks. Null tasks: loading. */
export const ProgressCard: React.FC<{
  tasks: readonly Tasks[] | null;
  onOpenTasks: () => void;
}> = ({ tasks, onOpenTasks }) => {
  const ui = useSpeelUI();
  const progress = tasks && progressOf(tasks);
  return (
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
                  onClick={onOpenTasks}
                />
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
};

/** What is due next. Null milestones: loading. */
export const NextMilestonesCard: React.FC<{
  milestones: readonly Milestone[] | null;
}> = ({ milestones }) => {
  const ui = useSpeelUI();
  const today = new Date();
  const next = milestones && nextMilestones(milestones);
  return (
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
  );
};

/** Who is on the project: its owner and reviewers. */
export const TeamCard: React.FC<{ project: Project }> = ({ project }) => (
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
);

/**
 * A project at a glance: what it is for, what else is recorded, its latest status, how far
 * its tasks have got, what is due next, and who is on it. `extra` goes after the milestones.
 */
export const OverviewCards: React.FC<{
  project: Project;
  version: number;
  tasks: readonly Tasks[] | null;
  milestones: readonly Milestone[] | null;
  latest: LatestStatus;
  onOpenStatus: () => void;
  onOpenTasks: () => void;
  extra?: React.ReactNode;
  /** Fields this host never shows, left out of Details. */
  omitFields?: readonly string[];
}> = ({
  project,
  version,
  tasks,
  milestones,
  latest,
  onOpenStatus,
  onOpenTasks,
  extra,
  omitFields,
}) => (
  <div data-feature="workspace.overview" className="pt-grid2">
    <div className="pt-stack">
      <AboutCard project={project} />
      <DetailsCard
        project={project}
        version={version}
        {...(omitFields ? { omitFields } : {})}
      />
    </div>
    <div className="pt-stack">
      <LatestStatusCard latest={latest} onOpenStatus={onOpenStatus} />
      <ProgressCard tasks={tasks} onOpenTasks={onOpenTasks} />
      <NextMilestonesCard milestones={milestones} />
      {extra}
      <TeamCard project={project} />
    </div>
  </div>
);
