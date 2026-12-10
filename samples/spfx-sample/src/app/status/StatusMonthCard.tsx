import * as React from "react";
import {
  SpeelForm,
  useOverlays,
  useSpeelContext,
  useSpeelUI,
} from "@speel/react";
import type { Project } from "../../entities/Project";
import type { ProjectStatus } from "../../entities/ProjectStatus";
import type { Tasks } from "../../entities/Tasks";
import type { Milestone } from "../../entities/Milestone";
import { Card } from "../shared/Card";
import { StatusPill } from "../shared/StatusPill";
import { errMsg } from "../shared/errors";
import { progressOf } from "../workspace/overview";
import { monthName } from "./months";
import { milestonesHit, suggestPercent } from "./statusRules";
import { startStatusAsync } from "./startStatus";
import { STATUS_SECTIONS } from "./statusForm";

/** What the tracker knows about the month, beside the form: never stored, always live. */
const FromTheTracker: React.FC<{
  month: string;
  tasks: Tasks[] | null;
  milestones: Milestone[] | null;
}> = ({ month, tasks, milestones }) => {
  const ui = useSpeelUI();
  if (!tasks || !milestones) return <ui.Spinner label="Loading tasks…" />;
  const { done, total } = progressOf(tasks);
  const suggested = suggestPercent(tasks);
  return (
    <ul aria-label="From the tracker" className="pt-list pt-meta">
      <li>
        Tasks done: {done} of {total}
      </li>
      <li>Milestones hit: {milestonesHit(milestones, month)}</li>
      <li>
        Suggested % complete: {suggested === null ? "—" : `${suggested}%`}
      </li>
    </ul>
  );
};

/**
 * One open month on the Status tab. With no status: what Start pre-fills, and Start. With one:
 * the status form, edited in place, beside what the tracker knows about the month.
 */
export const StatusMonthCard: React.FC<{
  project: Project;
  month: string;
  status: ProjectStatus | null;
  /** The latest earlier status, in any state: what Start carries over. */
  previous: ProjectStatus | null;
  tasks: Tasks[] | null;
  milestones: Milestone[] | null;
  /** The newest open month: its main button is the view's primary one. */
  emphasis: boolean;
  onChanged: () => Promise<void>;
}> = ({
  project,
  month,
  status,
  previous,
  tasks,
  milestones,
  emphasis,
  onChanged,
}) => {
  const ui = useSpeelUI();
  const db = useSpeelContext();
  const { toast } = useOverlays();
  const [starting, setStarting] = React.useState(false);
  const today = new Date();
  const label = monthName(month, today);

  const start = async (): Promise<void> => {
    if (starting || !tasks) return;
    setStarting(true);
    try {
      const outcome = await startStatusAsync(db, {
        project,
        month,
        tasks,
        previous,
      });
      if (outcome === "started") toast.success("Status started");
      else toast.warning(`${label} already has a status`);
      await onChanged();
    } catch (e) {
      toast.error(errMsg(e), { title: "Could not start the status" });
    } finally {
      setStarting(false);
    }
  };

  return (
    <Card
      title={`${label} status`}
      actions={status ? <StatusPill status={status.State ?? "Draft"} /> : null}
    >
      {!status ? (
        <div className="pt-stack">
          <p className="pt-meta pt-prose">
            {previous?.Month
              ? `Starts a draft. % complete is suggested from the tasks; issues and next steps carry over from ${monthName(previous.Month, today)}; the key update and progress start blank.`
              : "Starts a draft. % complete is suggested from the tasks; the rest starts blank."}
          </p>
          <div>
            <ui.Button
              text={`Start ${label} status`}
              iconName="Add"
              appearance={emphasis ? "primary" : "secondary"}
              disabled={starting || !tasks}
              onClick={() => void start()}
            />
          </div>
        </div>
      ) : (
        <div className="pt-grid2">
          <SpeelForm
            key={status.Id}
            entity={status}
            mode="edit"
            sections={STATUS_SECTIONS}
          />
          <FromTheTracker month={month} tasks={tasks} milestones={milestones} />
        </div>
      )}
    </Card>
  );
};
