import * as React from "react";
import {
  SpeelTable,
  useOverlays,
  useSpeelContext,
  useSpeelUI,
} from "@speel/react";
import type { Risk } from "../../entities/Risk";
import { Mitigation } from "../../entities/Mitigation";
import { errMsg } from "../shared/errors";
import { HealthBadge } from "../shared/HealthBadge";
import { PersonaName } from "../shared/PersonaName";
import { StatusPill } from "../shared/StatusPill";
import { useConfirmDelete } from "../shared/useConfirmDelete";
import { mitigationState, riskId } from "./rating";
import { MITIGATION_SECTIONS } from "./riskForm";

/** Soonest due first; undated last. */
const byDue = (a: Mitigation, b: Mitigation): number =>
  (a.DueDate?.getTime() ?? Infinity) - (b.DueDate?.getTime() ?? Infinity);

let nextId = 0;

/**
 * A risk's mitigations, inside its panel: what is being done, by whom, by when. Add and edit
 * open the form in a modal over the panel.
 */
export const RiskMitigations: React.FC<{
  risk: Risk;
  /** After any change, so the register's counts follow. */
  onChanged: () => void;
}> = ({ risk, onChanged }) => {
  const ui = useSpeelUI();
  const db = useSpeelContext();
  const { showForm, toast } = useOverlays();
  const confirmDelete = useConfirmDelete();
  const [rows, setRows] = React.useState<Mitigation[] | null>(null);
  const [headingId] = React.useState(() => `pt-mitigations-${++nextId}`);
  const id = risk.Id ?? 0;

  const alive = React.useRef(true);
  React.useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const latest = React.useRef(0);
  const load = React.useCallback(async (): Promise<void> => {
    const run = ++latest.current;
    try {
      const found = await db
        .set(Mitigation)
        .where((m) => m.RiskId.eq(id))
        .include((m) => m.Owner)
        .toArrayAsync();
      // A slower, older load never overwrites a newer one.
      if (alive.current && run === latest.current)
        setRows([...found].sort(byDue));
    } catch (e) {
      if (alive.current && run === latest.current) {
        toast.error(errMsg(e), { title: "Could not load mitigations" });
        setRows((r) => r ?? []);
      }
    }
  }, [db, id]);
  React.useEffect(() => {
    void load();
  }, [load]);

  const changed = (): void => {
    void load();
    onChanged();
  };

  // The modal returns focus to the control that opened it (Add mitigation, a row's Edit) as it
  // closes — except after an edit's Cancel has reverted it to its view, when the surface's form
  // has remounted and focus is lost. So an edit puts focus back on its opener itself.
  const add = async (): Promise<void> => {
    const draft = Object.assign(new Mitigation(), {
      Risk: risk,
      RiskId: risk.Id ?? null,
    });
    const { action } = await showForm({
      surface: "modal",
      title: `New mitigation for ${riskId(id)}`,
      entity: draft,
      mode: "create",
      sections: MITIGATION_SECTIONS,
    });
    if (action === "submit") {
      toast.success("Mitigation added");
      changed();
    }
  };
  const edit = async (m: Mitigation): Promise<void> => {
    const opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const { action } = await showForm({
      surface: "modal",
      title: `Edit: ${m.Strategy ?? "mitigation"}`,
      entity: m,
      mode: "edit",
      sections: MITIGATION_SECTIONS,
    });
    if (action === "submit") {
      toast.success("Mitigation saved");
      changed();
    }
    // After the surface's own restore has run (or not).
    requestAnimationFrame(() => {
      if (opener?.isConnected && !opener.contains(document.activeElement))
        opener.focus();
    });
  };
  const remove = async (m: Mitigation): Promise<void> => {
    await confirmDelete({
      title: "Delete mitigation?",
      message: `"${m.Strategy ?? "This mitigation"}" goes to the site recycle bin.`,
      label: "Deleting mitigation…",
      run: async (scope) => {
        const row = await scope.set(Mitigation).findAsync(m.Id ?? 0);
        if (row) scope.set(Mitigation).remove(row);
      },
      done: "Mitigation deleted",
      attempted: changed,
    });
  };

  const today = new Date();
  return (
    <section className="pt-panel-section" aria-labelledby={headingId}>
      <h3 id={headingId} className="pt-card-title">
        Mitigations
      </h3>
      {rows === null ? (
        <ui.Spinner label="Loading mitigations…" />
      ) : (
        <SpeelTable
          of={Mitigation}
          items={rows}
          width="100%"
          toolbar={
            <ui.Button
              text="Add mitigation"
              iconName="Add"
              appearance="secondary"
              onClick={() => void add()}
            />
          }
          columns={(m) => [
            m.Strategy,
            m.ActionPlan.with({ wrap: true }),
            m.Owner.with({ render: (r) => <PersonaName person={r.Owner} /> }),
            m.DueDate,
            m.Status.with({
              render: (r) => (
                <span className="pt-cell-row">
                  <StatusPill status={r.Status} />
                  {mitigationState(r, today) === "Overdue" && (
                    <HealthBadge health="late" label="Overdue" />
                  )}
                </span>
              ),
              exportValue: (r) => mitigationState(r, today),
            }),
          ]}
          rowActions={{
            onEdit: (m) => void edit(m),
            onDelete: (m) => void remove(m),
            // The panel has its own Edit; these name their mitigation.
            ariaLabel: (action, m) =>
              `${action === "delete" ? "Delete" : "Edit"} mitigation: ${m.Strategy ?? ""}`,
          }}
          emptyMessage="No mitigations yet — add one."
        />
      )}
    </section>
  );
};
