import * as React from "react";
import type { SpeelIdentity } from "@speel/identity";
import { useSpeelUI } from "@speel/react";
import type { ProjectDashboardContext } from "../../../speel/ProjectDashboardContext";
import type { SitePagesContext } from "../../../app/access/SitePagesContext";
import {
  checkAllCustomerAccessAsync,
  setUpAllAsync,
  setUpCustomerAccessAsync,
  type CustomerAccessReport,
} from "../../../app/access/customerAccess";

const errText = (e: unknown): string =>
  e instanceof Error ? e.message : String(e);

const STATE_TEXT: Record<CustomerAccessReport["state"], string> = {
  "not-set-up": "Not set up",
  "set-up": "Set up",
  drifted: "Drifted",
};

/** What a report says went wrong, for the status line: problems first, then drift. */
function shortfall(r: CustomerAccessReport): string {
  const drift = r.checks
    .filter((c) => c.report.status !== "matches")
    .map((c) => c.name);
  return [
    ...r.problems,
    ...(drift.length ? [`differs: ${drift.join(", ")}`] : []),
  ].join("; ");
}

function outcome(reports: readonly CustomerAccessReport[]): string {
  const done =
    reports.length === 1
      ? `Set up access for ${reports[0]!.customer.Title ?? "the customer"}.`
      : `Set up access for ${reports.length} customers.`;
  const short = reports
    .filter((r) => r.state !== "set-up" || r.problems.length > 0)
    .map((r) => `${r.customer.Title ?? r.customer.Id}: ${shortfall(r)}`);
  return short.length
    ? `${done} Not everything took — ${short.join(" ")}`
    : done;
}

/**
 * The Admin page's Customer access card: each customer's group, folders and grants, checked
 * against what they should be, with one click to set up or repair them. Only someone who can
 * manage permissions on the site sees the controls.
 */
export function CustomerAccessSetup({
  ctx,
  identity,
  sitePages,
}: {
  ctx: ProjectDashboardContext | undefined;
  identity: SpeelIdentity | undefined;
  sitePages: SitePagesContext | undefined;
}): React.ReactElement {
  const ui = useSpeelUI();
  const [allowed, setAllowed] = React.useState<boolean | null>(null);
  const [reports, setReports] = React.useState<CustomerAccessReport[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [status, setStatus] = React.useState("");
  const ready = ctx && identity && sitePages;

  const load = React.useCallback(async (): Promise<void> => {
    if (!ctx || !identity || !sitePages) return;
    setReports(await checkAllCustomerAccessAsync(ctx, identity, sitePages));
  }, [ctx, identity, sitePages]);

  React.useEffect(() => {
    if (!identity) return;
    let live = true;
    void (async () => {
      try {
        const may =
          await identity.authorization.hasPermission("managePermissions");
        if (!live) return;
        setAllowed(may);
        if (may) await load();
      } catch (e) {
        if (live) setStatus(`Could not check customer access: ${errText(e)}`);
      }
    })();
    return () => {
      live = false;
    };
  }, [identity, load]);

  const run = async (
    work: () => Promise<CustomerAccessReport[]>,
  ): Promise<void> => {
    setBusy(true);
    setStatus("");
    try {
      let done: string;
      try {
        done = outcome(await work());
      } catch (e) {
        setStatus(`Could not set up access: ${errText(e)}`);
        return;
      }
      setStatus(done);
      try {
        await load();
      } catch (e) {
        // The set up happened: keep saying so, and say the list is stale.
        setStatus(`${done} Could not refresh the list: ${errText(e)}`);
      }
    } finally {
      setBusy(false);
    }
  };

  const body = (): React.ReactNode => {
    if (!ready || allowed === null) return <p>Connecting to SharePoint…</p>;
    if (!allowed)
      return <p>You need permission to manage permissions on this site.</p>;
    return (
      <>
        <table>
          <thead>
            <tr>
              <th scope="col">Customer</th>
              <th scope="col">Access</th>
              <th scope="col">
                <span className="ms-hiddenVisually">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {reports.map((r) => {
              const drift = r.checks
                .filter((c) => c.report.status !== "matches")
                .map((c) => c.name);
              return (
                <tr key={r.customer.Id}>
                  <td>{r.customer.Title}</td>
                  <td>
                    {STATE_TEXT[r.state]}
                    {r.state === "drifted" && drift.length > 0 && (
                      <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
                        {drift.map((d) => (
                          <li key={d}>{d}</li>
                        ))}
                      </ul>
                    )}
                  </td>
                  <td>
                    <ui.Button
                      text="Set up access"
                      appearance="secondary"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => [
                          await setUpCustomerAccessAsync(
                            ctx,
                            identity,
                            sitePages,
                            r.customer,
                          ),
                        ])
                      }
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <ui.Button
          text="Set up all"
          appearance="secondary"
          disabled={busy || reports.length === 0}
          onClick={() =>
            void run(() => setUpAllAsync(ctx, identity, sitePages))
          }
        />
      </>
    );
  };

  return (
    <section aria-labelledby="customer-access-title" style={{ marginTop: 24 }}>
      <h3 id="customer-access-title">Customer access</h3>
      <p>
        Each customer&apos;s group reads its own projects and nothing else. Set
        up a customer before creating its projects; run it again to repair
        drift.
      </p>
      {body()}
      <p role="status">{status}</p>
    </section>
  );
}
