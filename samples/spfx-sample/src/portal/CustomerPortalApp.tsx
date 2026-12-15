import * as React from "react";
import { SpeelProvider, type PeopleSearch } from "@speel/react";
import { fluentV8Adapter } from "@speel/react/fluent-v8";
import type { SpeelIdentity } from "@speel/identity";
import type { ProjectDashboardContext } from "../speel/ProjectDashboardContext";
import { AppStyles } from "../app/shared/styles";
import { useNarrowFlag } from "../app/shared/frame";
import { usePortalRoute } from "./usePortalRoute";
import { PortalProjects } from "./PortalProjects";
import { PortalWorkspace } from "./PortalWorkspace";

export interface CustomerPortalAppProps {
  ctx: ProjectDashboardContext;
  /** Optional: without it the portal still works, keeping table views in this browser. */
  identity?: SpeelIdentity;
  peopleSearch?: PeopleSearch;
}

/** The portal's one screen: the projects, or — when the URL names one — a project. */
const PortalScreen: React.FC = () => {
  const [route] = usePortalRoute();
  return route.project !== undefined ? (
    <PortalWorkspace key={route.project} projectId={route.project} />
  ) : (
    <PortalProjects />
  );
};

/**
 * The customer portal: a customer's projects, read-only. Fluent only — it never takes the
 * host's skin — and it reads only lists a customer can: no risks, comments or reports.
 */
export const CustomerPortalApp: React.FC<CustomerPortalAppProps> = ({
  ctx,
  identity,
  peopleSearch,
}) => {
  const frame = React.useRef<HTMLDivElement>(null);
  useNarrowFlag(frame);
  return (
    <div className="pt-app">
      <AppStyles />
      <SpeelProvider
        db={ctx}
        ui={fluentV8Adapter}
        {...(identity ? { identity } : {})}
        {...(peopleSearch ? { peopleSearch } : {})}
      >
        <div className="pt-frame" ref={frame}>
          <header className="pt-header">
            <h2 className="pt-app-name">Customer Portal</h2>
          </header>
          {/* Not <main>: the SharePoint page around the web part already has one. */}
          <div>
            <PortalScreen />
          </div>
        </div>
      </SpeelProvider>
    </div>
  );
};
