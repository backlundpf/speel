import {
  asRoleAssignments,
  type PermissionKind,
  type ResourceRef,
  type SpeelIdentity,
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

const SYSTEM_LEVELS = new Set([
  "Limited Access",
  "Web-Only Limited Access",
  "Limited View",
  "Limited Edit",
]);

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
  /**
   * What a GROUP may do on `resource`, from the assignments that govern it (an inheriting
   * securable reports its parent's): the stand-in when the site has no user outside its own
   * groups to `probe` as. Built-in levels map to view/edit; any other non-system level counts
   * as both, so an unexpected grant fails a "no" rather than passing it.
   */
  groupProbe(
    resource: ResourceRef,
    groupId: number,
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
    groupProbe: async (resource, groupId, kinds) => {
      const snap = await identity.permissions.for(resource).securable();
      const roles = asRoleAssignments(snap.RoleAssignments ?? [])
        .filter((a) => a.member.Id === groupId)
        .flatMap((a) => a.roles)
        .filter((r) => !SYSTEM_LEVELS.has(r));
      const view = roles.length > 0;
      const edit = roles.some((r) => r !== "Read" && r !== "View Only");
      const out: Partial<Record<PermissionKind, boolean>> = {};
      for (const k of kinds)
        out[k] =
          k === "viewListItems" ? view : k === "editListItems" ? edit : false;
      return out;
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
