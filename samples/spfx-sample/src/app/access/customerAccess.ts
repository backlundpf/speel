// Customer access, provisioned and checked: each customer's group and folders, and the
// permission state of every securable a customer needs, applied through identity's reconcile
// engine. Desired states come from accessModel; this module reads what SharePoint holds,
// compares, and converges. Running it twice changes nothing the second time.
import {
  EntityState,
  SHARED_VIEWS_LIST,
  type DbSet,
  type Principal,
} from "@speel/core";
import {
  GroupOwnerNotSetException,
  USER_SETTINGS_LIST,
  applySecurable,
  applySecurables,
  asRoleAssignments,
  diffSecurable,
  itemIn,
  list,
  planOperations,
  web,
  type DesiredPermissions,
  type ISecurable,
  type PlannedOperation,
  type ResourceRef,
  type RoleAssignment,
  type SecurableReport,
  type SiteGroup,
  type SpeelIdentity,
} from "@speel/identity";
import type { ProjectDashboardContext } from "../../speel/ProjectDashboardContext";
import { Customer } from "../../entities/Customer";
import type { Project } from "../../entities/Project";
import type { ProjectStatus } from "../../entities/ProjectStatus";
import {
  customerFolder,
  customerFolderDesired,
  customerGroupTitle,
  folderFor,
  PORTAL_PAGE,
  sharedDesired,
  statusDesired,
  TEAM_PAGE,
  webDesired,
} from "./accessModel";
import { SITE_PAGES_LIST, type SitePagesContext } from "./SitePagesContext";

export type AccessState = "not-set-up" | "set-up" | "drifted";

/** One securable's state, named for people ("Tasks folder", "Tags list"). */
export interface SecurableCheck {
  name: string;
  report: SecurableReport;
}

export interface CustomerAccessReport {
  customer: Customer;
  state: AccessState;
  /** Every securable the customer depends on, its own and the shared ones. */
  checks: SecurableCheck[];
  /** What setting up could not do (an owner not set, an apply that failed), for people. */
  problems: string[];
}

/** A securable to converge: what it is, and what it should grant. */
interface Target {
  name: string;
  /** Null when the securable is not there to read (a missing folder or page). */
  resource: ResourceRef | null;
  desired: DesiredPermissions;
  /** Why `resource` is null. */
  missing?: string;
  /** Setting up reports a missing resource as a problem, not only as a check's drift. */
  problemWhenMissing?: boolean;
  /**
   * Only ever granted on, never revoked from, broken or reset — the web. One that inherits
   * from its parent is not touched at all.
   */
  grantOnly?: boolean;
  /** Its permissions, already read for this run (the web's, read for the environment). */
  known?: ISecurable;
}

/** Something converging a target could not do. */
interface Problem {
  target: Target;
  message: string;
}

interface Readout {
  target: Target;
  snapshot: ISecurable | null;
  report: SecurableReport;
  plan: PlannedOperation[];
  /** Why the securable's permissions could not be read (the report then says so). */
  error?: string;
}

/** Who the layout names: the web's team and owners, the web's grants, every customer group. */
interface Env {
  team: Principal;
  owners: Principal;
  /** The web's permissions as read. */
  site: ISecurable;
  web: RoleAssignment[];
  groups: Principal[];
}

const PORTAL_MISSING = `The customer portal page (${PORTAL_PAGE}) is missing from Site Pages.`;

const WEB_INHERITS =
  "This site inherits its permissions from its parent site; give the team Full Control there.";

const errText = (e: unknown): string =>
  e instanceof Error ? e.message : String(e);

/** A customer's group as a principal the desired states can name. */
const groupOf = (c: Customer): Principal =>
  ({
    Id: c.GroupId ?? 0,
    Title: customerGroupTitle(c.Title ?? `Customer ${c.Id ?? 0}`),
    PrincipalType: 8,
  }) as Principal;

/** The customer-visible lists and the set that addresses each one's folders. */
function visibleSets(ctx: ProjectDashboardContext): [string, DbSet<never>][] {
  return (
    [
      ["Projects", ctx.projects],
      ["Programs", ctx.programs],
      ["Tasks", ctx.tasks],
      ["Milestones", ctx.milestones],
      ["ProjectStatuses", ctx.statuses],
      ["ProjectArtifacts", ctx.artifacts],
    ] as [string, unknown][]
  ).map(([title, set]) => [title, set as DbSet<never>]);
}

async function associatedAsync(
  identity: SpeelIdentity,
): Promise<{ team: Principal; owners: Principal }> {
  const { owners, members } = await identity.groups.associated();
  if (!owners || !members) {
    throw new Error(
      "This site has no associated Owners or Members group; customer access needs both.",
    );
  }
  return { team: members, owners };
}

async function envAsync(
  ctx: ProjectDashboardContext,
  identity: SpeelIdentity,
): Promise<Env> {
  const [{ team, owners }, site, customers] = await Promise.all([
    associatedAsync(identity),
    identity.permissions.for(web()).securable(),
    ctx.customers.toArrayAsync(),
  ]);
  return {
    team,
    owners,
    site,
    // The web as set-up leaves it (the team at Full Control), so the shared securables'
    // copies of it agree with the web after this same apply.
    web: webDesired(asRoleAssignments(site.RoleAssignments), team).assignments,
    groups: customers.filter((c) => (c.GroupId ?? 0) > 0).map(groupOf),
  };
}

/** The customer's own securables: its folders, its row, and the statuses in its folder. */
async function customerTargets(
  ctx: ProjectDashboardContext,
  env: Env,
  customer: Customer,
): Promise<Target[]> {
  const folder = customerFolder(customer.Id ?? 0);
  const group = groupOf(customer);
  const desired = customerFolderDesired(env.team, env.owners, group);
  const folders = await Promise.all(
    visibleSets(ctx).map(async ([title, set]): Promise<Target> => {
      const id = await set.getFolderIdAsync(folder);
      return id === null
        ? {
            name: `${title} folder`,
            resource: null,
            desired,
            missing: `The ${title} list has no ${folder} folder.`,
          }
        : { name: `${title} folder`, resource: itemIn(title, id), desired };
    }),
  );
  const statusFolder = folders.find((f) => f.name === "ProjectStatuses folder");
  const statuses: ProjectStatus[] = statusFolder?.resource
    ? await ctx.statuses.where((b) => b.inFolder(folder)).toArrayAsync()
    : [];
  return [
    ...folders,
    {
      name: "Customer record",
      resource: itemIn("Customers", customer.Id ?? 0),
      desired,
    },
    ...statuses.map((s): Target => ({
      name: `Status "${s.Title ?? s.Id}"`,
      resource: itemIn("ProjectStatuses", s.Id ?? 0),
      desired: statusDesired(s.State ?? "Draft", env.team, env.owners),
    })),
  ];
}

/** What every customer needs, once for all of them. */
async function sharedTargets(
  sitePages: SitePagesContext,
  env: Env,
): Promise<Target[]> {
  const [portalId, teamId] = await Promise.all([
    sitePages.pageIdAsync(PORTAL_PAGE),
    sitePages.pageIdAsync(TEAM_PAGE),
  ]);
  const read = sharedDesired(env.web, env.groups, "Read");
  return [
    { name: "Tags list", resource: list("Tags"), desired: read },
    {
      name: "Shared views list",
      resource: list(SHARED_VIEWS_LIST),
      desired: read,
    },
    {
      name: "User settings list",
      resource: list(USER_SETTINGS_LIST),
      desired: sharedDesired(env.web, env.groups, "Contribute"),
    },
    portalId === null
      ? {
          name: "Portal page",
          resource: null,
          desired: read,
          missing: PORTAL_MISSING,
          problemWhenMissing: true,
        }
      : {
          name: "Portal page",
          resource: itemIn(SITE_PAGES_LIST, portalId),
          desired: read,
        },
    // The team's page inherits from Site Pages, which grants customers nothing: whatever an
    // earlier layout gave them there goes. No team page, nothing to keep them out of.
    ...(teamId === null
      ? []
      : [
          {
            name: "Team page",
            resource: itemIn(SITE_PAGES_LIST, teamId),
            desired: { inherits: true, assignments: [] },
          },
        ]),
    {
      name: "Site (team access)",
      resource: web(),
      // env.web is what the web holds plus the team's Full Control; the apply grants only.
      desired: { inherits: false, assignments: env.web },
      grantOnly: true,
      known: env.site,
    },
  ];
}

function missingReport(detail: string): SecurableReport {
  return {
    status: "drift",
    unique: false,
    assignments: [],
    differences: [{ kind: "missing", detail }],
  };
}

async function readAsync(
  identity: SpeelIdentity,
  targets: readonly Target[],
): Promise<Readout[]> {
  return Promise.all(
    targets.map(async (target): Promise<Readout> => {
      if (target.resource === null) {
        return {
          target,
          snapshot: null,
          report: missingReport(target.missing ?? `${target.name} is missing.`),
          plan: [],
        };
      }
      let snapshot: ISecurable;
      try {
        snapshot =
          target.known ??
          (await identity.permissions.for(target.resource).securable());
      } catch (e) {
        // One unreadable securable is reported on its own; the others go on.
        const error = errText(e);
        return {
          target,
          snapshot: null,
          report: missingReport(
            `Its permissions could not be read (${error}).`,
          ),
          plan: [],
          error,
        };
      }
      return {
        target,
        snapshot,
        report: diffSecurable(snapshot, target.desired),
        plan: planOperations(snapshot, target.desired),
      };
    }),
  );
}

/**
 * Apply every drifted plan, never letting a grant land on a securable that still inherits:
 * such a grant edits the PARENT's assignments, which would widen access far past the target.
 *
 * Phase 1 applies the plans of securables that are already unique, the web's (grant-only),
 * and — on each inheriting securable — only the break plus grants to the team and the
 * owners, who hold Full Control on the web anyway, so even a failed break widens nothing.
 * Phase 2 re-reads each of those, and grants the rest only where it now has unique
 * permissions. One apply when nothing needs breaking.
 */
async function convergeAsync(
  identity: SpeelIdentity,
  readouts: readonly Readout[],
  env: Env,
  problems: Problem[],
): Promise<void> {
  const safe = new Set([env.team.Id, env.owners.Id]);
  for (const r of readouts) {
    if (r.target.resource === null && r.target.problemWhenMissing)
      problems.push({
        target: r.target,
        message: r.target.missing ?? `${r.target.name} is missing.`,
      });
    if (r.error !== undefined)
      problems.push({
        target: r.target,
        message: `${r.target.name}: its permissions could not be read (${r.error}), so it was not set up.`,
      });
  }
  const drifted = readouts.flatMap((r): Readout[] => {
    if (r.snapshot === null || r.plan.length === 0) return [];
    if (!r.target.grantOnly) return [r];
    // Breaking an inheriting web's inheritance would cut it off from its parent site.
    if (r.snapshot.HasUniqueRoleAssignments !== true) {
      problems.push({ target: r.target, message: WEB_INHERITS });
      return [];
    }
    const plan = r.plan.filter((op) => op.kind === "grant");
    return plan.length > 0 ? [{ ...r, plan }] : [];
  });
  const breaks = (r: Readout): boolean =>
    r.plan.some((op) => op.kind === "break");
  const breaking = drifted.filter(breaks);
  const first = drifted.map((r) => ({
    target: r.target,
    plan: breaks(r)
      ? r.plan.filter(
          (op) =>
            op.kind === "break" ||
            (op.kind === "grant" && safe.has(op.principal?.Id)),
        )
      : r.plan,
  }));
  await applyAll(identity, first, problems);
  if (breaking.length === 0) return;

  const reread = await readAsync(
    identity,
    breaking.map((r) => r.target),
  );
  const second: { target: Target; plan: PlannedOperation[] }[] = [];
  for (const r of reread) {
    if (r.error !== undefined) {
      problems.push({
        target: r.target,
        message: `${r.target.name}: its permissions could not be read again after its inheritance was broken (${r.error}), so nothing more was granted on it.`,
      });
    } else if (r.snapshot?.HasUniqueRoleAssignments !== true) {
      problems.push({
        target: r.target,
        message: `${r.target.name}: it still inherits its permissions, so nothing more was granted on it.`,
      });
    } else if (r.plan.length > 0) {
      second.push({ target: r.target, plan: r.plan });
    }
  }
  await applyAll(identity, second, problems);
}

async function applyAll(
  identity: SpeelIdentity,
  entries: readonly { target: Target; plan: PlannedOperation[] }[],
  problems: Problem[],
): Promise<void> {
  const batch = entries.filter((e) => e.plan.length > 0);
  if (batch.length === 0) return;
  const results = await applySecurables(
    identity,
    batch.map((e) => ({
      resource: e.target.resource as ResourceRef,
      plan: e.plan,
    })),
  );
  results.forEach((r, i) => {
    const target = batch[i]!.target;
    if (!r.ok)
      problems.push({ target, message: `${target.name}: ${r.message}` });
  });
}

function reportOf(
  customer: Customer,
  readouts: readonly Readout[],
  problems: string[],
): CustomerAccessReport {
  const checks = readouts.map((r) => ({
    name: r.target.name,
    report: r.report,
  }));
  return {
    customer,
    state: checks.every((c) => c.report.status === "matches")
      ? "set-up"
      : "drifted",
    checks,
    problems,
  };
}

/** What a customer group's description carries, so a later run knows the group is this
 *  customer's and not merely a same-titled one. */
const groupMarker = (customer: Customer): string =>
  `(customer #${customer.Id ?? 0})`;

/**
 * The customer's group: the stored one, one an earlier half-run made for this customer (its
 * description carries the customer's marker and no other customer stores it), or a new one —
 * owned by the site's Owners group, and stored on the customer. A same-titled group that is
 * not provably this customer's is never adopted (granting it would open this customer's
 * folders to its members): that is reported, and null comes back.
 */
async function ensureGroupAsync(
  ctx: ProjectDashboardContext,
  identity: SpeelIdentity,
  customer: Customer,
  owners: Principal,
  problems: string[],
): Promise<SiteGroup | null> {
  const title = customerGroupTitle(customer.Title ?? `Customer ${customer.Id}`);
  let group = customer.GroupId
    ? await identity.groups.get(customer.GroupId)
    : null;
  if (group === null) {
    const named = await identity.groups.getByName(title);
    if (named !== null) {
      const claimed = (await ctx.customers.toArrayAsync()).some(
        (c) => c.Id !== customer.Id && c.GroupId === named.Id,
      );
      if (
        claimed ||
        !(named.Description ?? "").includes(groupMarker(customer))
      ) {
        problems.push(
          `A site group named '${title}' already exists and is not this customer's: rename the customer (or that group), then set up again.`,
        );
        return null;
      }
      group = named;
    }
  }
  if (group === null) {
    try {
      group = await identity.groups.create(title, {
        owner: owners,
        description: `Read access to ${customer.Title ?? "this customer"}'s projects in the project tracker ${groupMarker(customer)}.`,
      });
    } catch (e) {
      // The group exists; only its owner did not take. Creating again would hit "name taken".
      if (!(e instanceof GroupOwnerNotSetException)) throw e;
      group = e.group;
    }
  }
  if (group.OwnerId !== owners.Id) {
    try {
      await identity.groups.setOwner(group, owners);
    } catch (e) {
      problems.push(
        `${title}: its owner could not be set to ${owners.Title ?? "the Owners group"} (${errText(e)}).`,
      );
    }
  }
  const groupId = group.Id ?? null;
  if (customer.GroupId !== groupId)
    await storeGroupAsync(ctx, customer, groupId);
  return group;
}

/**
 * Store the customer's group through a scope of its own, so nothing else pending on the
 * shared context is saved with it. The context's own instance is re-read (it is stale
 * otherwise, and would read as an edit), and the caller's instance — maybe a copy — follows.
 */
async function storeGroupAsync(
  ctx: ProjectDashboardContext,
  customer: Customer,
  groupId: number | null,
): Promise<void> {
  const scope = ctx.createScope();
  const row = await scope.customers.findAsync(customer.Id ?? 0);
  if (!row) throw new Error("This customer no longer exists.");
  row.GroupId = groupId;
  await scope.saveChangesAsync();
  ctx.changeTracker.detectChanges();
  const held = ctx.changeTracker
    .entries(Customer)
    .find((e) => e.entity.Id === customer.Id);
  if (held?.state === EntityState.Unchanged) {
    try {
      await held.reload();
    } catch {
      // Stored either way; the assignment below brings the instance up to date.
    }
  }
  Object.assign(customer, { GroupId: groupId });
}

/** Create the customer's folder in every customer-visible list (idempotent). */
async function ensureFoldersAsync(
  ctx: ProjectDashboardContext,
  customer: Customer,
  problems: string[],
): Promise<void> {
  const folder = customerFolder(customer.Id ?? 0);
  await Promise.all(
    visibleSets(ctx).map(async ([title, set]) => {
      try {
        await set.ensureFolderAsync(folder);
      } catch (e) {
        problems.push(`${title} folder: ${errText(e)}`);
      }
    }),
  );
}

const notSetUp = (customer: Customer): CustomerAccessReport => ({
  customer,
  state: "not-set-up",
  checks: [],
  problems: [],
});

/** Where the customer stands, without changing anything. */
export async function checkCustomerAccessAsync(
  ctx: ProjectDashboardContext,
  identity: SpeelIdentity,
  sitePages: SitePagesContext,
  customer: Customer,
): Promise<CustomerAccessReport> {
  const [report] = await checkAllAsync(ctx, identity, sitePages, [customer]);
  return report!;
}

/**
 * Where every customer stands, without changing anything. What all of them share (the web,
 * its groups, the shared lists, the app page) is read once, and the customers one at a time,
 * so a long customer list does not fan out into SharePoint's throttling.
 */
export async function checkAllCustomerAccessAsync(
  ctx: ProjectDashboardContext,
  identity: SpeelIdentity,
  sitePages: SitePagesContext,
): Promise<CustomerAccessReport[]> {
  return checkAllAsync(
    ctx,
    identity,
    sitePages,
    await ctx.customers.toArrayAsync(),
  );
}

async function checkAllAsync(
  ctx: ProjectDashboardContext,
  identity: SpeelIdentity,
  sitePages: SitePagesContext,
  customers: readonly Customer[],
): Promise<CustomerAccessReport[]> {
  // Nothing site-wide is read when no customer is set up.
  if (!customers.some((c) => c.GroupId)) {
    return customers.map((customer) => notSetUp(customer));
  }
  const env = await envAsync(ctx, identity);
  const shared = await readAsync(identity, await sharedTargets(sitePages, env));
  const reports: CustomerAccessReport[] = [];
  for (const c of customers) {
    if (!c.GroupId) {
      reports.push(notSetUp(c));
      continue;
    }
    const mine = await readAsync(identity, await customerTargets(ctx, env, c));
    reports.push(reportOf(c, [...mine, ...shared], []));
  }
  return reports;
}

/** Set up (or repair) one customer, and what every customer shares. */
export async function setUpCustomerAccessAsync(
  ctx: ProjectDashboardContext,
  identity: SpeelIdentity,
  sitePages: SitePagesContext,
  customer: Customer,
): Promise<CustomerAccessReport> {
  const [report] = await setUpAsync(ctx, identity, sitePages, [customer]);
  return report!;
}

/** Set up (or repair) every customer: the shared securables once, each customer in turn. */
export async function setUpAllAsync(
  ctx: ProjectDashboardContext,
  identity: SpeelIdentity,
  sitePages: SitePagesContext,
): Promise<CustomerAccessReport[]> {
  return setUpAsync(
    ctx,
    identity,
    sitePages,
    await ctx.customers.toArrayAsync(),
  );
}

async function setUpAsync(
  ctx: ProjectDashboardContext,
  identity: SpeelIdentity,
  sitePages: SitePagesContext,
  customers: readonly Customer[],
): Promise<CustomerAccessReport[]> {
  const { owners } = await associatedAsync(identity);
  const problems = new Map<Customer, string[]>(customers.map((c) => [c, []]));
  // A customer whose group could not be had is reported and left out; the others go on.
  const ready: Customer[] = [];
  for (const c of customers) {
    const mine = problems.get(c)!;
    try {
      if ((await ensureGroupAsync(ctx, identity, c, owners, mine)) === null)
        continue;
    } catch (e) {
      mine.push(`Its group could not be created: ${errText(e)}`);
      continue;
    }
    await ensureFoldersAsync(ctx, c, mine);
    ready.push(c);
  }
  const env = await envAsync(ctx, identity);
  const shared = await sharedTargets(sitePages, env);
  const own = new Map<Customer, Target[]>();
  for (const c of ready) own.set(c, await customerTargets(ctx, env, c));

  const all = [...shared, ...ready.flatMap((c) => own.get(c)!)];
  const applied: Problem[] = [];
  await convergeAsync(identity, await readAsync(identity, all), env, applied);
  const about = (targets: readonly Target[]): string[] =>
    applied.filter((p) => targets.includes(p.target)).map((p) => p.message);

  // The post-apply state, read fresh.
  const after = await envAsync(ctx, identity);
  const sharedAfter = await readAsync(
    identity,
    await sharedTargets(sitePages, after),
  );
  const reports: CustomerAccessReport[] = [];
  for (const c of customers) {
    if (!ready.includes(c)) {
      reports.push({
        customer: c,
        state: c.GroupId ? "drifted" : "not-set-up",
        checks: [],
        problems: problems.get(c)!,
      });
      continue;
    }
    const mine = await readAsync(
      identity,
      await customerTargets(ctx, after, c),
    );
    reports.push(
      reportOf(
        c,
        [...mine, ...sharedAfter],
        [...problems.get(c)!, ...about([...own.get(c)!, ...shared])],
      ),
    );
  }
  return reports;
}

/**
 * After a save that changed a customer project's status State: a draft becomes the team's
 * alone, a submitted (or locked) one inherits its folder's permissions again. Internal
 * projects are left alone. Never throws: "failed" means the status saved but who can see it
 * did not change — Admin's Customer access repairs it. Without identity (it did not start), a
 * customer project's status is "failed": nothing could change who sees it.
 */
export async function syncStatusPermissionsAsync(
  identity: SpeelIdentity | undefined,
  status: ProjectStatus,
  project: Project,
): Promise<"ok" | "failed"> {
  if (folderFor(project) === undefined) return "ok";
  if (!identity) return "failed";
  try {
    const { team, owners } = await associatedAsync(identity);
    const resource = itemIn("ProjectStatuses", status.Id ?? 0);
    const snapshot = await identity.permissions.for(resource).securable();
    const plan = planOperations(
      snapshot,
      statusDesired(status.State ?? "Draft", team, owners),
    );
    if (plan.length === 0) return "ok";
    // A draft's plan grants only the team and the owners, who hold Full Control above it
    // anyway, so it is safe in one apply even if the break did not land.
    const result = await applySecurable(identity, resource, plan);
    return result.ok ? "ok" : "failed";
  } catch {
    return "failed";
  }
}
