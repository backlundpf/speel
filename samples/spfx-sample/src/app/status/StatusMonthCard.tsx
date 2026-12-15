import * as React from "react";
import {
  SpeelForm,
  useOverlays,
  useSpeelContext,
  useIdentity,
  useSpeelUI,
  type EntityForm,
  type FormSection,
  type SpeelAction,
} from "@speel/react";
import type { Project } from "../../entities/Project";
import type { ProjectStatus } from "../../entities/ProjectStatus";
import type { Tasks } from "../../entities/Tasks";
import type { Milestone } from "../../entities/Milestone";
import { Card } from "../shared/Card";
import { StatusPill } from "../shared/StatusPill";
import { errMsg } from "../shared/errors";
import { filledFields } from "../shared/fields";
import { progressOf } from "../workspace/overview";
import { monthName } from "./months";
import { milestonesHit, suggestPercent } from "./statusRules";
import { startStatusAsync } from "./startStatus";
import { syncStatusPermissionsAsync } from "../access/customerAccess";
import { STATUS_SECTIONS } from "./statusForm";
import type { StatusState } from "../../entities/statusValues";

/** The status form's sections with only what `status` holds: how a final month reads. */
export function filledSections(status: ProjectStatus): FormSection[] {
  return STATUS_SECTIONS.map((s) => ({
    ...s,
    fields: filledFields(status, s.fields),
  })).filter((s) => s.fields.length > 0);
}

/** Shown when a status saved but its permissions (draft: team only) did not follow. */
export const ACCESS_NOT_UPDATED =
  "Saved, but who can see it was not updated. Run Customer access on Admin to repair.";

/** The toast for a save that moved the status from `before` to `after`. */
const savedMessage = (before: string | null, after: StatusState): string =>
  before !== "Submitted" && after === "Submitted"
    ? "Status submitted"
    : before === "Submitted" && after === "Draft"
      ? "Status back to draft"
      : "Status saved";

let nextId = 0;

/** What the tracker knows about the month, beside the form: never stored, always live. */
const FromTheTracker: React.FC<{
  month: string;
  tasks: Tasks[] | null;
  milestones: Milestone[] | null;
  failed: boolean;
}> = ({ month, tasks, milestones, failed }) => {
  const ui = useSpeelUI();
  const [id] = React.useState(() => `pt-tracker-${++nextId}`);
  if (failed) return <p className="pt-meta">Could not load tasks.</p>;
  if (!tasks || !milestones) return <ui.Spinner label="Loading tasks…" />;
  const { done, total } = progressOf(tasks);
  const suggested = suggestPercent(tasks);
  return (
    <div className="pt-list pt-meta">
      <div id={id} className="pt-label">
        From the tracker
      </div>
      <ul aria-labelledby={id} className="pt-list">
        <li>
          Tasks done: {done} of {total}
        </li>
        <li>Milestones hit: {milestonesHit(milestones, month)}</li>
        <li>
          Suggested % complete: {suggested === null ? "—" : `${suggested}%`}
        </li>
      </ul>
    </div>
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
  /** The tasks could not load: Start goes ahead with nothing to suggest. */
  tasksFailed: boolean;
  /** How many statuses this month has: more than one is a race two Starts lost. */
  count: number;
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
  tasksFailed,
  count,
  emphasis,
  onChanged,
}) => {
  const ui = useSpeelUI();
  const db = useSpeelContext();
  const identity = useIdentity();
  const { toast } = useOverlays();
  const [starting, setStarting] = React.useState(false);
  // A save in flight: the buttons wait for it.
  const [busy, setBusy] = React.useState(false);
  // After Start or a save the form is replaced, and the button that had focus with it: focus
  // goes to the card's title, so the place on the page is kept.
  const root = React.useRef<HTMLDivElement>(null);
  const refocus = React.useRef(false);
  React.useEffect(() => {
    if (!refocus.current) return;
    const title = root.current?.querySelector<HTMLElement>(".pt-card-title");
    if (!title) return;
    refocus.current = false;
    title.tabIndex = -1;
    title.focus();
  });
  // Bumped after each save: the form remounts in edit mode over the saved row.
  const [formKey, setFormKey] = React.useState(0);
  const saving = React.useRef<{
    before: string | null;
    after: StatusState;
  } | null>(null);
  const today = new Date();
  const label = monthName(month, today);

  // Each button sets the state it saves as, then submits: the form's own validation then asks
  // for what submitting needs (RAG and key update are required exactly when submitting).
  const saveAs = (ef: EntityForm, state: StatusState): Promise<void> => {
    if (saving.current || !status) return Promise.resolve(); // a double click saves once
    saving.current = { before: status.State, after: state };
    setBusy(true);
    ef.form.setFieldValue("State", state);
    return ef.submit().finally(() => {
      saving.current = null;
      setBusy(false);
    });
  };
  const onSaved = (): void => {
    const move = saving.current;
    toast.success(
      move ? savedMessage(move.before, move.after) : "Status saved",
    );
    // Draft ⇄ Submitted changes who may see it (a customer's drafts are the team's alone).
    if (move && move.before !== move.after && status && identity)
      void syncStatusPermissionsAsync(identity, status, project).then((r) => {
        if (r === "failed") toast.warning(ACCESS_NOT_UPDATED);
      });
    refocus.current = true;
    setFormKey((k) => k + 1);
    void onChanged();
  };
  const actions = (state: string | null): SpeelAction<EntityForm>[] =>
    state === "Submitted"
      ? [
          {
            key: "save",
            text: "Save",
            primary: emphasis,
            disabled: busy,
            onClick: (ef) => void saveAs(ef, "Submitted"),
          },
          {
            key: "draft",
            text: "Back to draft",
            disabled: busy,
            onClick: (ef) => void saveAs(ef, "Draft"),
          },
        ]
      : [
          {
            key: "submit",
            text: "Submit",
            primary: emphasis,
            disabled: busy,
            onClick: (ef) => void saveAs(ef, "Submitted"),
          },
          {
            key: "draft",
            text: "Save draft",
            disabled: busy,
            onClick: (ef) => void saveAs(ef, "Draft"),
          },
        ];

  const start = async (): Promise<void> => {
    if (starting || !tasks) return;
    setStarting(true);
    try {
      const { outcome, access } = await startStatusAsync(db, {
        project,
        month,
        tasks,
        previous,
        ...(identity ? { identity } : {}),
      });
      if (outcome === "started") toast.success("Status started");
      else toast.warning(`${label} already has a status`);
      if (access === "failed") toast.warning(ACCESS_NOT_UPDATED);
      await onChanged();
      refocus.current = true;
    } catch (e) {
      toast.error(errMsg(e), { title: "Could not start the status" });
    } finally {
      setStarting(false);
    }
  };

  return (
    <div ref={root}>
      <Card
        title={`${label} status`}
        actions={
          status ? <StatusPill status={status.State ?? "Draft"} /> : null
        }
      >
        {count > 1 && (
          <p className="pt-meta pt-card-note">
            {`${label} has ${count} statuses (started twice at once); this is the first one.`}
          </p>
        )}
        {!status ? (
          <div className="pt-stack">
            <p className="pt-meta pt-prose">
              {previous?.Month
                ? `Starts a draft. % complete is suggested from the tasks; issues and next steps carry over from ${monthName(previous.Month, today)}; the key update and progress start blank.`
                : "Starts a draft. % complete is suggested from the tasks; the rest starts blank."}
            </p>
            {tasksFailed && (
              <p className="pt-meta">
                Could not load tasks. % complete starts blank.
              </p>
            )}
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
        ) : status.State === "Locked" ? (
          <div className="pt-stack">
            <p className="pt-meta">
              {"Locked — this month's report is final."}
            </p>
            <SpeelForm
              key={`${status.Id}:${formKey}`}
              entity={status}
              mode="view"
              allowEdit={false}
              sections={filledSections(status)}
            />
          </div>
        ) : (
          <div className="pt-grid2">
            <SpeelForm
              key={`${status.Id}:${formKey}`}
              entity={status}
              mode="edit"
              sections={STATUS_SECTIONS}
              actions={actions(status.State)}
              onSaved={onSaved}
            />
            <FromTheTracker
              month={month}
              tasks={tasks}
              milestones={milestones}
              failed={tasksFailed}
            />
          </div>
        )}
      </Card>
    </div>
  );
};
