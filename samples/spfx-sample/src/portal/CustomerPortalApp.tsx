import type * as React from "react";
import type { SpeelIdentity } from "@speel/identity";
import type { ProjectDashboardContext } from "../speel/ProjectDashboardContext";

export interface CustomerPortalAppProps {
  ctx: ProjectDashboardContext;
  identity?: SpeelIdentity;
}

/** The customer portal: built in a later step. */
export const CustomerPortalApp: React.FC<CustomerPortalAppProps> = () => null;
