import * as React from "react";
import { SpeelProvider, SpeelUIProvider } from "@speel/react";
import { fluentV8Adapter } from "@speel/react/fluent-v8";
import { MigrationsManager } from "@speel/react/migrations";
import type { Migrator } from "@speel/migrations";
import type { SpeelIdentity } from "@speel/identity";
import type { ProjectDashboardContext } from "../../../speel/ProjectDashboardContext";
import type { SitePagesContext } from "../../../app/access/SitePagesContext";
import { ReportManagersSetup } from "./ReportManagersSetup";
import { CustomerAccessSetup } from "./CustomerAccessSetup";
import { ProgramsSetup } from "./ProgramsSetup";

/** The migrations UI renders through the skin, so the admin page picks one. It needs
 *  no `SpeelProvider`: the cards that read data take their context as a prop. */
export function AdminDashboard({
  migrator,
  identity,
  ctx,
  sitePages,
}: {
  migrator?: Migrator;
  identity?: SpeelIdentity;
  ctx?: ProjectDashboardContext;
  sitePages?: SitePagesContext;
}): React.ReactElement {
  return (
    <SpeelUIProvider ui={fluentV8Adapter}>
      <section style={{ padding: 16 }}>
        <h2>Speel Admin</h2>
        {migrator ? (
          <MigrationsManager migrator={migrator} />
        ) : (
          <p>Connecting to SharePoint…</p>
        )}
        <ReportManagersSetup identity={identity} />
        <CustomerAccessSetup
          ctx={ctx}
          identity={identity}
          sitePages={sitePages}
        />
        {ctx && (
          // Forms need the data context; only this card has one.
          <SpeelProvider db={ctx} ui={fluentV8Adapter}>
            <ProgramsSetup />
          </SpeelProvider>
        )}
      </section>
    </SpeelUIProvider>
  );
}
