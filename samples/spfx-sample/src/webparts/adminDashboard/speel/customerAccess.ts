import type {
  PermissionKind,
  ResourceRef,
  SpeelIdentity,
} from "@speel/identity";
import type { ProjectDashboardContext } from "../../../speel/ProjectDashboardContext";
import type { SitePagesContext } from "../../../app/access/SitePagesContext";
import {
  checkCustomerAccessAsync,
  setUpAllAsync,
  setUpCustomerAccessAsync,
  syncStatusPermissionsAsync,
  type CustomerAccessReport,
} from "../../../app/access/customerAccess";

/** Customer access from the console, and for the live proof spec. */
export interface ICustomerAccess {
  /** Every customer's state, without changing anything. */
  check(): Promise<CustomerAccessReport[]>;
  /** Set up (or repair) one customer by id. */
  setUp(customerId: number): Promise<CustomerAccessReport>;
  /** Set up (or repair) every customer. */
  setUpAll(): Promise<CustomerAccessReport[]>;
  /** Re-apply a status's draft/submitted permissions, as the app does after a State change. */
  sync(statusId: number): Promise<"ok" | "failed">;
  /** What `login` may do on `resource`, asked of SharePoint fresh (no cached answer). */
  probe(
    resource: ResourceRef,
    login: string,
    kinds: readonly PermissionKind[],
  ): Promise<Partial<Record<PermissionKind, boolean>>>;
  /** The admin page's identity, for a test's group membership and cleanup. */
  identity: SpeelIdentity;
}

export function buildCustomerAccess(
  ctx: ProjectDashboardContext,
  identity: SpeelIdentity,
  sitePages: SitePagesContext,
): ICustomerAccess {
  const customer = async (id: number) => {
    const c = await ctx.customers.findAsync(id);
    if (!c) throw new Error(`No customer ${id}.`);
    return c;
  };
  return {
    identity,
    check: async () =>
      Promise.all(
        (await ctx.customers.toArrayAsync()).map((c) =>
          checkCustomerAccessAsync(ctx, identity, sitePages, c),
        ),
      ),
    setUp: async (id) =>
      setUpCustomerAccessAsync(ctx, identity, sitePages, await customer(id)),
    setUpAll: () => setUpAllAsync(ctx, identity, sitePages),
    sync: async (statusId) => {
      const status = await ctx.statuses.findAsync(statusId);
      if (!status) throw new Error(`No status ${statusId}.`);
      const project = await ctx.projects.findAsync(status.ProjectId ?? 0);
      if (!project) throw new Error(`Status ${statusId} has no project.`);
      return syncStatusPermissionsAsync(identity, status, project);
    },
    probe: async (resource, login, kinds) => {
      // Permissions change under the probe between asks; a cached mask would be stale.
      identity.authorization.clearCache();
      const out: Partial<Record<PermissionKind, boolean>> = {};
      for (const k of kinds)
        out[k] = await identity.authorization.hasPermission(k, resource, login);
      return out;
    },
  };
}
