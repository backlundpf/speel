import * as React from "react";
import type { FormSection } from "@speel/react";
import {
  SpeelForm,
  SpeelPanel,
  useOverlays,
  useSpeelContext,
  useSpeelUI,
} from "@speel/react";
import { Risk } from "../../entities/Risk";
import { errMsg } from "../shared/errors";
import { filledFields } from "../shared/fields";
import { StatusPill } from "../shared/StatusPill";
import { useConfirmDelete } from "../shared/useConfirmDelete";
import { useInlineEdit } from "../shared/useInlineEdit";
import { RatingBadge } from "./RatingBadge";
import { rating, riskId } from "./rating";
import { missingRequired, riskFormSections } from "./riskForm";
import { deleteRiskAsync } from "./deleteRisk";
import {
  closeRiskAsync,
  reopenRiskAsync,
  startOfToday,
  type ClosePatch,
} from "./closeRisk";

/** The panel header already shows the title, so view mode leaves it out, as it does every
 *  field with nothing recorded. */
const viewSections = (risk: Risk): FormSection[] =>
  riskFormSections(risk)
    .map((s) => ({
      ...s,
      fields: filledFields(
        risk,
        s.fields.filter((f) => f !== "Title"),
      ),
    }))
    .filter((s) => s.fields.length > 0);

/**
 * One risk, beside the register: its rating and state, its form (read first; the app
 * switches it to edit and back), Close or Reopen, and — below — its mitigations.
 */
export const RiskPanel: React.FC<{
  risk: Risk | null;
  onClose: () => void;
  onChanged: () => void;
  /** Below the form: the risk's mitigations. */
  children?: (risk: Risk) => React.ReactNode;
}> = ({ risk, onClose, onChanged, children }) => {
  const ui = useSpeelUI();
  const db = useSpeelContext();
  const { toast, showForm } = useOverlays();
  const confirmDelete = useConfirmDelete();
  const { mode, edit, backToView, formArea, editButton } = useInlineEdit(risk);
  const [moreOpen, setMoreOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  // Bumped after a change: the entity changed in place, so the header and view re-read it.
  const [version, setVersion] = React.useState(0);
  const changed = (): void => {
    setVersion((v) => v + 1);
    onChanged();
  };

  const [sectionsKey, setSectionsKey] = React.useState(0);
  const alive = React.useRef(true);
  React.useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  // Close is a copy of the risk, closed as of today, in a one-question form: "create" mode, so
  // Cancel closes it (an edit-mode surface's Cancel drops back to a read-only view). The copy
  // only collects the answers; the save goes through a scope, like Reopen, then the panel's
  // risk is re-read. A risk edited outside the app may lack a required field the save checks:
  // the form asks for those too, rather than refusing over a field it does not show.
  const close = async (r: Risk): Promise<void> => {
    const draft = db.set(Risk).clone(r);
    draft.IsOpen = false;
    draft.ClosedDate = startOfToday();
    const missing = missingRequired(r);
    const { action } = await showForm({
      surface: "modal",
      title: `Close ${riskId(r.Id ?? 0)}`,
      entity: draft,
      mode: "create",
      fields: [...missing, "ClosedDate"],
      onSubmit: async (d) => {
        const answered = d as Risk;
        const patch: ClosePatch = { ClosedDate: answered.ClosedDate };
        for (const f of missing) Object.assign(patch, { [f]: answered[f] });
        await closeRiskAsync(db, r.Id ?? 0, patch);
        try {
          await db.entry(r).reload();
        } catch {
          // Closed; the list reload that follows shows it either way.
        }
      },
    });
    if (action === "submit") {
      toast.success("Risk closed");
      changed();
    }
  };
  // Reopen saves through a scope (nothing pending if it fails), then re-reads the risk this
  // context holds, which the scope does not refresh.
  const reopen = async (r: Risk): Promise<void> => {
    setBusy(true);
    try {
      await reopenRiskAsync(db, r.Id ?? 0);
    } catch (e) {
      if (alive.current) {
        toast.error(errMsg(e), { title: "Could not reopen the risk" });
        setBusy(false);
      }
      return;
    }
    try {
      await db.entry(r).reload();
      if (alive.current) toast.success("Risk reopened");
    } catch (e) {
      if (alive.current)
        toast.error(errMsg(e), {
          title: "Reopened, but could not refresh the risk",
        });
    } finally {
      if (alive.current) {
        setBusy(false);
        changed();
      }
    }
  };
  const remove = async (r: Risk): Promise<void> => {
    const deleted = await confirmDelete({
      title: "Delete risk?",
      message: `"${riskId(r.Id ?? 0)} ${r.Title ?? ""}" and its mitigations go to the site recycle bin.`,
      label: "Deleting risk…",
      run: (scope) => deleteRiskAsync(scope, r.Id ?? 0),
      done: "Risk deleted",
      // Its mitigations go in a save of their own, first: even a failed delete may have
      // taken some, so the list and the panel's sections re-read.
      attempted: () => {
        onChanged();
        setSectionsKey((k) => k + 1);
      },
    });
    if (deleted) onClose();
  };

  const title = risk
    ? `${riskId(risk.Id ?? 0)} · ${risk.Title?.trim() || "(Untitled risk)"}`
    : "Risk";
  const sections = risk ? viewSections(risk) : [];
  return (
    <SpeelPanel
      open={risk !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={title}
      size="large"
    >
      {risk && (
        <div data-feature="risk.panel" className="pt-panel-body">
          <div className="pt-panel-head">
            <RatingBadge rating={rating(risk.Likelihood, risk.Impact)} />
            <StatusPill status={risk.IsOpen === false ? "Closed" : "Open"} />
            {mode === "view" && (
              <div className="pt-toolbar-end">
                <span ref={editButton}>
                  <ui.Button
                    text="Edit"
                    iconName="Edit"
                    appearance="secondary"
                    onClick={edit}
                  />
                </span>
                {risk.IsOpen === false ? (
                  <ui.Button
                    text="Reopen"
                    iconName="Undo"
                    appearance="secondary"
                    disabled={busy}
                    onClick={() => void reopen(risk)}
                  />
                ) : (
                  <ui.Button
                    text="Close risk"
                    iconName="Completed"
                    appearance="secondary"
                    onClick={() => void close(risk)}
                  />
                )}
                <ui.Menu
                  open={moreOpen}
                  onOpenChange={setMoreOpen}
                  sections={[
                    {
                      key: "risk",
                      items: [
                        {
                          key: "delete",
                          text: "Delete risk",
                          iconName: "Delete",
                          onClick: () => void remove(risk),
                        },
                      ],
                    },
                  ]}
                  trigger={
                    <ui.IconButton
                      iconName="More"
                      title="More"
                      ariaLabel="More risk actions"
                      ariaHasPopup="menu"
                      ariaExpanded={moreOpen}
                      onClick={() => setMoreOpen(!moreOpen)}
                    />
                  }
                />
              </div>
            )}
          </div>
          <div ref={formArea}>
            {mode === "edit" ? (
              <SpeelForm
                key={`edit:${version}`}
                entity={risk}
                mode="edit"
                sections={riskFormSections(risk)}
                onSaved={() => {
                  toast.success("Risk saved");
                  backToView();
                  changed();
                }}
                onCancel={backToView}
              />
            ) : sections.length > 0 ? (
              <SpeelForm
                key={`view:${version}`}
                entity={risk}
                mode="view"
                allowEdit={false}
                sections={sections}
              />
            ) : (
              <p className="pt-meta">Nothing else recorded yet.</p>
            )}
          </div>
          <React.Fragment key={sectionsKey}>{children?.(risk)}</React.Fragment>
        </div>
      )}
    </SpeelPanel>
  );
};
