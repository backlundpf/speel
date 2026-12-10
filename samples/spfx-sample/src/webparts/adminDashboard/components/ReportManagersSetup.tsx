import * as React from "react";
import type { SpeelIdentity } from "@speel/identity";
import { useSpeelUI } from "@speel/react";
import {
  REPORT_MANAGERS,
  ensureReportManagersAsync,
} from "../../../app/reports/reportManagers";

const errText = (e: unknown): string =>
  e instanceof Error ? e.message : String(e);

/** The Admin page's one-click setup for who may finalise the monthly report. */
export function ReportManagersSetup({
  identity,
}: {
  identity: SpeelIdentity | undefined;
}): React.ReactElement {
  const ui = useSpeelUI();
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState("");

  const ensure = async (): Promise<void> => {
    if (!identity) return;
    setBusy(true);
    try {
      const { created, added } = await ensureReportManagersAsync(identity);
      setResult(
        created
          ? `Created the ${REPORT_MANAGERS} group and added you.`
          : added
            ? `Added you to the ${REPORT_MANAGERS} group.`
            : `The ${REPORT_MANAGERS} group exists and you are in it.`,
      );
    } catch (e) {
      setResult(`Could not set up the group: ${errText(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="report-managers-title" style={{ marginTop: 24 }}>
      <h3 id="report-managers-title">{REPORT_MANAGERS}</h3>
      <p>
        Report managers can finalise and reopen the monthly report. Add other
        people in the site&apos;s group settings.
      </p>
      <ui.Button
        text={`Ensure ${REPORT_MANAGERS} group`}
        appearance="secondary"
        disabled={!identity || busy}
        onClick={() => void ensure()}
      />
      <p role="status">{identity ? result : "Connecting to SharePoint…"}</p>
    </section>
  );
}
