import * as React from "react";
import {
  useCurrentUser,
  useOverlays,
  useSpeelContext,
  useSpeelUI,
} from "@speel/react";
import { errMsg } from "../shared/errors";
import { monthName } from "../status/months";
import { finaliseMonthAsync, OversizedReportError } from "./finaliseMonth";
import { canFinalise, canReopen, type MonthReportState } from "./reportMonths";
import { refreshMonthStatuses, reopenMonthAsync } from "./reopenMonth";
import { useReportManager } from "./useReportManager";

/**
 * Finalise and Reopen (and their notes) for one month: the buttons for the header's bar, and what they
 * need to say under it — who may use them, a month only previewed, a finalise stuck half-way.
 * `onDone` runs after every attempt, whatever came of it: the screen re-reads.
 */
export function useReportActions(i: {
  month: string;
  state: MonthReportState;
  today: Date;
  /** The open projects with no submitted status, when known. */
  missing: readonly string[] | null;
  onDone: () => Promise<void>;
}): { actions: React.ReactNode; notes: React.ReactNode } {
  const ui = useSpeelUI();
  const db = useSpeelContext();
  const { confirm, tasks, toast } = useOverlays();
  const { user } = useCurrentUser();
  const manager = useReportManager();
  const [busy, setBusy] = React.useState(false);
  const label = monthName(i.month, i.today);
  const allowed = manager === "member";

  const finalise = async (): Promise<void> => {
    const missing = i.missing ?? [];
    const ok = await confirm({
      title: `Finalise ${label}?`,
      confirmText: "Finalise",
      message: (
        <div className="pt-stack">
          <p className="pt-prose">
            This freezes the report and locks the month&apos;s submitted
            statuses.
          </p>
          {missing.length > 0 && (
            <>
              <p className="pt-prose">
                These open projects have no submitted status and will show
                &quot;No status submitted&quot;:
              </p>
              <ul className="pt-bullets">
                {missing.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      ),
    });
    if (!ok) return;
    setBusy(true);
    try {
      const outcome = await tasks.run(
        () => finaliseMonthAsync(db, i.month, { userId: user?.Id ?? null }),
        { label: `Finalising ${label}…`, blocking: true },
      );
      if (outcome === "already") toast.warning(`${label} is already finalised`);
      else toast.success(`${label} finalised`);
    } catch (e) {
      if (e instanceof OversizedReportError)
        toast.error(e.message, { title: "Finalise stopped" });
      else toast.error(errMsg(e), { title: "Finalise did not complete" });
    } finally {
      await refreshMonthStatuses(db, i.month);
      setBusy(false);
      await i.onDone();
    }
  };

  const reopen = async (): Promise<void> => {
    const ok = await confirm({
      title: `Reopen ${label}?`,
      confirmText: "Reopen",
      message:
        "Its statuses unlock and the report shows live data until it is finalised again.",
    });
    if (!ok) return;
    setBusy(true);
    try {
      await tasks.run(() => reopenMonthAsync(db, i.month), {
        label: `Reopening ${label}…`,
        blocking: true,
      });
      toast.success(`${label} reopened`);
    } catch (e) {
      toast.error(errMsg(e), { title: "Could not reopen the month" });
    } finally {
      await refreshMonthStatuses(db, i.month);
      setBusy(false);
      await i.onDone();
    }
  };

  const offered = canFinalise(i.state);
  const reopenable = canReopen(i.state);
  const actions =
    offered || reopenable ? (
      <>
        {reopenable && (
          <ui.Button
            text="Reopen"
            appearance="secondary"
            iconName="Undo"
            disabled={!allowed || busy}
            onClick={() => void reopen()}
          />
        )}
        {offered && (
          <ui.Button
            text={i.state === "Finalising" ? "Finalise again" : "Finalise"}
            appearance="primary"
            // The confirm names who has not submitted: not before that is known.
            disabled={!allowed || busy || i.missing === null}
            onClick={() => void finalise()}
          />
        )}
      </>
    ) : null;

  const who =
    manager === "not-member"
      ? "Only Report Managers can finalise."
      : manager === "unavailable"
        ? "Report Managers can't be checked right now."
        : manager === "no-identity"
          ? "This page cannot check who is a Report Manager."
          : null;
  const notes = (
    <>
      {i.state === "Finalising" && (
        <ui.MessageBar intent="error">
          Finalise did not complete. Nothing in this month is final yet.
        </ui.MessageBar>
      )}
      {manager === "no-group" && (
        <ui.MessageBar intent="info">
          There is no Report Managers group yet. A site owner can create it on
          the Admin page.
        </ui.MessageBar>
      )}
      {(offered || reopenable) && who && <p className="pt-meta">{who}</p>}
      {!offered && i.state !== "Finalised" && (
        <p className="pt-meta">
          Preview only — this month is no longer open for finalising.
        </p>
      )}
    </>
  );
  return { actions, notes };
}
