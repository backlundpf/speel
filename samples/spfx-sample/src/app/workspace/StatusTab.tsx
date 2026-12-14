import * as React from "react";
import { useOverlays, useSpeelContext, useSpeelUI } from "@speel/react";
import type { Project } from "../../entities/Project";
import type { ProjectStatus } from "../../entities/ProjectStatus";
import { Tasks } from "../../entities/Tasks";
import { Milestone } from "../../entities/Milestone";
import { errMsg } from "../shared/errors";
import { useOpenMonths } from "../status/finalisedMonths";
import { latestBefore, oneEachMonth, statusFor } from "../status/statusRules";
import { StatusMonthCard } from "../status/StatusMonthCard";
import { PastMonths } from "../status/PastMonths";

/**
 * A project's monthly statuses: a card per open month, newest first — Start, or the status
 * form beside what the tracker knows. Opening the tab never creates a status.
 */
export const StatusTab: React.FC<{
  project: Project;
  /** The workspace's statuses for this project; null while loading. */
  statuses: ProjectStatus[] | null;
  reload: () => Promise<void>;
  /** The last load failed. */
  failed: boolean;
}> = ({ project, statuses, reload, failed }) => {
  const ui = useSpeelUI();
  const db = useSpeelContext();
  const { toast } = useOverlays();
  const [tasks, setTasks] = React.useState<Tasks[] | null>(null);
  const [milestones, setMilestones] = React.useState<Milestone[] | null>(null);
  const [tasksFailed, setTasksFailed] = React.useState(false);
  const [retrying, setRetrying] = React.useState(false);
  const projectId = project.Id ?? 0;
  const months = useOpenMonths(new Date());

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
    ])
      .then(([t, m]) => {
        if (!live) return;
        setTasks(t);
        setMilestones(m);
      })
      .catch((e) => {
        if (!live) return;
        toast.error(errMsg(e), { title: "Could not load tasks" });
        // Start still works, with nothing to suggest.
        setTasks([]);
        setMilestones([]);
        setTasksFailed(true);
      });
    return () => {
      live = false;
    };
  }, [db, projectId]);

  if (!statuses || !months) return <ui.Spinner label="Loading status…" />;

  // Nothing loaded: say so rather than offer to start months that may have statuses already.
  if (failed && statuses.length === 0)
    return (
      <div className="pt-empty">
        <p className="pt-prose">Could not load statuses.</p>
        <ui.Button
          text="Retry"
          iconName="Refresh"
          appearance="secondary"
          disabled={retrying}
          onClick={() => {
            setRetrying(true);
            void reload().finally(() => setRetrying(false));
          }}
        />
      </div>
    );

  const own = oneEachMonth(statuses);

  return (
    <div className="pt-stack">
      <div data-feature="status.month" className="pt-stack">
        {months.map((month, i) => (
          <StatusMonthCard
            key={month}
            project={project}
            month={month}
            status={statusFor(statuses, month)}
            count={statuses.filter((s) => s.Month === month).length}
            previous={latestBefore(own, month)}
            tasks={tasks}
            milestones={milestones}
            tasksFailed={tasksFailed}
            emphasis={i === 0}
            onChanged={reload}
          />
        ))}
      </div>
      <PastMonths rows={statuses} open={months} />
    </div>
  );
};
