import type { SpeelIdentity } from "@speel/identity";
import { finaliseMonthAsync } from "../../../app/reports/finaliseMonth";
import type { ProjectDashboardContext } from "../../../speel/ProjectDashboardContext";
import { Project } from "../../../entities/Project";
import { Programs } from "../../../entities/Programs";
import { Tags } from "../../../entities/Tags";
import { Customer } from "../../../entities/Customer";
import { Tasks, type TaskStatus } from "../../../entities/Tasks";
import { Milestone, type MilestoneStatus } from "../../../entities/Milestone";
import { Risk } from "../../../entities/Risk";
import { Mitigation } from "../../../entities/Mitigation";
import type { MitigationStatus, RiskLevel } from "../../../entities/riskValues";
import { ProjectStatus } from "../../../entities/ProjectStatus";
import { RAG_VALUES } from "../../../entities/statusValues";
import { addMonths, monthKey } from "../../../app/status/months";
import { statusTitle } from "../../../app/status/statusRules";
import { customerFolder } from "../../../app/access/accessModel";
import { syncStatusPermissionsAsync } from "../../../app/access/customerAccess";

// People-field slots (Owner / Reviewers), filled from the people in the site's
// Members group in order (repeating when it has fewer than five), or the
// signed-in user when it has none, so the demo data seeds on any site.
const USERS = ["user1", "user2", "user3", "user4", "user5"] as const;
type UserSlot = (typeof USERS)[number];

const PROGRAMS = ["Platform", "Mobile", "Data"];
const TAGS = ["frontend", "backend", "infrastructure", "design"];
const CUSTOMERS: { Title: string; ContactName: string }[] = [
  { Title: "Contoso", ContactName: "Alice Hale" },
  { Title: "Fabrikam", ContactName: "Ben Osei" },
  { Title: "Northwind", ContactName: "Cara Lindqvist" },
];

interface ProjectSeed {
  Title: string;
  Status: Project["Status"];
  Priority: Project["Priority"];
  Budget: number;
  owner: UserSlot;
  reviewers: UserSlot[];
  program: string;
  tags: string[];
  daysOut: number;
}

const PROJECTS: ProjectSeed[] = [
  {
    Title: "Customer Portal",
    Status: "Active",
    Priority: "High",
    Budget: 75000,
    owner: "user1",
    reviewers: ["user2", "user3"],
    program: "Platform",
    tags: ["frontend", "backend"],
    daysOut: 45,
  },
  {
    Title: "Mobile Checkout",
    Status: "Planning",
    Priority: "Critical",
    Budget: 120000,
    owner: "user2",
    reviewers: ["user1"],
    program: "Mobile",
    tags: ["frontend"],
    daysOut: 90,
  },
  {
    Title: "Data Warehouse Migration",
    Status: "Active",
    Priority: "Medium",
    Budget: 40000,
    owner: "user3",
    reviewers: ["user5", "user4"],
    program: "Data",
    tags: ["infrastructure", "backend"],
    daysOut: 120,
  },
  {
    Title: "Design System Refresh",
    Status: "On Hold",
    Priority: "Low",
    Budget: 15000,
    owner: "user4",
    reviewers: ["user2"],
    program: "Platform",
    tags: ["design", "frontend"],
    daysOut: 60,
  },
  {
    Title: "API Gateway",
    Status: "Complete",
    Priority: "High",
    Budget: 55000,
    owner: "user5",
    reviewers: ["user1", "user3"],
    program: "Platform",
    tags: ["backend", "infrastructure"],
    daysOut: -10,
  },
  {
    Title: "Offline Sync",
    Status: "Planning",
    Priority: "Medium",
    Budget: 30000,
    owner: "user1",
    reviewers: ["user5"],
    program: "Mobile",
    tags: ["frontend", "backend"],
    daysOut: 75,
  },
];

/** Every seeded project's workspace: a few tasks across the board, two milestones. */
const TASK_SEEDS: {
  Title: string;
  Status: TaskStatus;
  daysOut: number;
  hours: number;
  assign?: UserSlot;
}[] = [
  {
    Title: "Kick-off",
    Status: "Done",
    daysOut: -10,
    hours: 2,
    assign: "user1",
  },
  {
    Title: "Requirements",
    Status: "In Progress",
    daysOut: 5,
    hours: 8,
    assign: "user2",
  },
  { Title: "Vendor sign-off", Status: "Blocked", daysOut: 12, hours: 1 },
  { Title: "Build", Status: "To Do", daysOut: 20, hours: 24, assign: "user3" },
  { Title: "Review", Status: "To Do", daysOut: 30, hours: 4 },
];
const MILESTONE_SEEDS: {
  Title: string;
  Status: MilestoneStatus;
  plannedDaysOut: number;
  actualDaysOut?: number;
  Significant: boolean;
}[] = [
  {
    Title: "Scope agreed",
    Status: "Complete",
    plannedDaysOut: -7,
    actualDaysOut: -6,
    Significant: false,
  },
  { Title: "Launch", Status: "Planned", plannedDaysOut: 45, Significant: true },
];

/** Every seeded project's last two months, submitted (RAG cycling by project). The e2e checks
 *  the carry-forward against last month's issues and next steps. */
const STATUS_SEEDS: {
  monthsBack: number;
  PercentComplete: number;
  KeyUpdate: string;
  Progress: string;
  Issues: string;
  NextSteps: string;
}[] = [
  {
    monthsBack: 2,
    PercentComplete: 30,
    KeyUpdate: "Scope agreed with the sponsor",
    Progress: "Requirements gathered and signed off",
    Issues: "Vendor contract still in review",
    NextSteps: "Start the build",
  },
  {
    monthsBack: 1,
    PercentComplete: 45,
    KeyUpdate: "Build under way",
    Progress: "First increment demonstrated",
    Issues: "Waiting on vendor sign-off",
    NextSteps: "Finish the build",
  },
];

/** Every seeded project's risks, one per rating band, each with its mitigations. */
const RISK_SEEDS: {
  Title: string;
  Likelihood: RiskLevel;
  Impact: RiskLevel;
  owner?: UserSlot;
  mitigations: {
    Strategy: string;
    ActionPlan: string;
    daysOut: number;
    Status: MitigationStatus;
    owner?: UserSlot;
  }[];
}[] = [
  {
    Title: "Key supplier delivers late",
    Likelihood: "High",
    Impact: "High",
    owner: "user1",
    mitigations: [
      {
        Strategy: "Reduce",
        ActionPlan: "Weekly delivery check-in with the supplier",
        daysOut: -5, // overdue
        Status: "In progress",
        owner: "user1",
      },
      {
        Strategy: "Transfer",
        ActionPlan: "Late-delivery penalty in the contract",
        daysOut: 14,
        Status: "Not started",
      },
    ],
  },
  {
    Title: "Users resist the new process",
    Likelihood: "Medium",
    Impact: "Medium",
    owner: "user2",
    mitigations: [
      {
        Strategy: "Run a pilot", // written in: not one of the four strategies
        ActionPlan: "Pilot with one team before the rollout",
        daysOut: 10,
        Status: "Not started",
        owner: "user2",
      },
    ],
  },
  {
    Title: "Test environment unavailable",
    Likelihood: "Low",
    Impact: "Medium",
    mitigations: [
      {
        Strategy: "Accept",
        ActionPlan: "Book the shared environment a week ahead",
        daysOut: 21,
        Status: "Done",
      },
    ],
  },
];

const inDays = (n: number): Date => new Date(Date.now() + n * 86_400_000);

/**
 * For each customer that is set up — it has a group, and its folders exist — its own program
 * and one project, with a task, a milestone, last month's submitted status and this month's
 * draft (made the team's alone), all in the customer's folders. A customer not set up is
 * skipped: Admin's Customer access creates its folders. Idempotent by title.
 */
export async function seedCustomerProjectsAsync(
  ctx: ProjectDashboardContext,
  identity: SpeelIdentity,
): Promise<{ seeded: string[]; skipped: string[] }> {
  const seeded: string[] = [];
  const skipped: string[] = [];
  const thisMonth = monthKey(new Date());
  // A customer program outside its customer's folder (an older seed linked root programs to
  // customers) is one the customer cannot read: it is a customer's no more.
  const programs = await ctx.programs.toArrayAsync();
  const owned = new Set<number>();
  for (const id of new Set(programs.map((p) => p.CustomerId ?? 0)))
    if (id > 0)
      for (const p of await ctx.programs
        .where((b) => b.inFolder(customerFolder(id), { recursive: true }))
        .toArrayAsync())
        if (p.CustomerId === id && p.Id != null) owned.add(p.Id);
  const strays = programs.filter(
    (p) => (p.CustomerId ?? 0) > 0 && p.Id != null && !owned.has(p.Id),
  );
  for (const p of strays) p.CustomerId = null;
  const cleared = strays.length;
  if (cleared) {
    await ctx.saveChangesAsync();
    console.log(
      `  ${cleared} customer program(s) outside their customer's folder made internal.`,
    );
  }
  for (const c of await ctx.customers.toArrayAsync()) {
    const name = c.Title ?? `Customer ${c.Id}`;
    const folder = customerFolder(c.Id ?? 0);
    const ready =
      (c.GroupId ?? 0) > 0 &&
      (await ctx.projects.getFolderIdAsync(folder)) !== null;
    if (!ready) {
      skipped.push(name);
      continue;
    }
    const at = { folder };
    const programTitle = `${name} services`;
    let program = await ctx.programs
      .where((p) => p.Title.eq(programTitle))
      .firstOrDefaultAsync();
    if (!program) {
      program = Object.assign(new Programs(), {
        Title: programTitle,
        CustomerId: c.Id ?? null,
      });
      ctx.programs.add(program, at);
      await ctx.saveChangesAsync();
    }
    const projectTitle = `${name} rollout`;
    if (await ctx.projects.where((p) => p.Title.eq(projectTitle)).anyAsync()) {
      seeded.push(name);
      continue;
    }
    const project = Object.assign(new Project(), {
      Title: projectTitle,
      Status: "Active",
      Priority: "Medium",
      Budget: 30000,
      IsPublic: false,
      StartDate: inDays(-30),
      DueDate: inDays(60),
      Objective: `Roll out the ${name} service, with ${name} reading along.`,
      ProgramId: program.Id ?? null,
      CustomerId: c.Id ?? null,
    } satisfies Partial<Project>);
    ctx.projects.add(project, at);
    await ctx.saveChangesAsync();
    const projectId = project.Id ?? null;
    ctx.tasks.add(
      Object.assign(new Tasks(), {
        Title: "Agree scope",
        Status: "In Progress" as TaskStatus,
        DueDate: inDays(7),
        ProjectId: projectId,
      }),
      at,
    );
    ctx.milestones.add(
      Object.assign(new Milestone(), {
        Title: "Go live",
        Status: "Planned" as MilestoneStatus,
        PlannedDate: inDays(45),
        Significant: true,
        ProjectId: projectId,
      }),
      at,
    );
    const lastMonth = addMonths(thisMonth, -1);
    ctx.statuses.add(
      Object.assign(new ProjectStatus(), {
        Title: statusTitle(projectTitle, lastMonth),
        Month: lastMonth,
        State: "Submitted",
        Rag: "Green",
        PercentComplete: 20,
        KeyUpdate: "Scope agreed with the customer",
        ProjectId: projectId,
      }),
      at,
    );
    const draft = Object.assign(new ProjectStatus(), {
      Title: statusTitle(projectTitle, thisMonth),
      Month: thisMonth,
      State: "Draft",
      PercentComplete: 30,
      ProjectId: projectId,
    });
    ctx.statuses.add(draft, at);
    await ctx.saveChangesAsync();
    if (
      (await syncStatusPermissionsAsync(identity, draft, project)) === "failed"
    )
      console.warn(
        `  ${projectTitle}: this month's draft could not be made the team's alone; run Customer access on Admin.`,
      );
    seeded.push(name);
  }
  return { seeded, skipped };
}

/** Idempotently create the named lookup rows (Programs/Tags) and return Title → Id. */
async function ensureLookups<T extends { Id?: number; Title?: string | null }>(
  ctx: ProjectDashboardContext,
  set: { toArrayAsync(): Promise<T[]>; add(e: T): unknown },
  ctor: new () => T,
  titles: string[],
): Promise<Record<string, number>> {
  const byTitle = new Map<string, T>();
  for (const e of await set.toArrayAsync())
    if (e.Title) byTitle.set(e.Title, e);
  let added = false;
  for (const title of titles) {
    if (!byTitle.has(title)) {
      const e = new ctor();
      e.Title = title;
      set.add(e);
      byTitle.set(title, e);
      added = true;
    }
  }
  if (added) await ctx.saveChangesAsync(); // assigns server Ids to the new rows
  const map: Record<string, number> = {};
  for (const [title, e] of byTitle) if (e.Id != null) map[title] = e.Id;
  return map;
}

/**
 * Seed the Project Dashboard's live lists with demo Programs, Tags, Customers, Projects, and
 * each project's tasks, milestones, risks and mitigations.
 * Idempotent by Title (re-running won't duplicate). Requires the lists to exist —
 * run migrations first. Exposed on `window.pd.seed()`. People fields are
 * filled from the site's Members group.
 */
export function buildSeed(
  ctx: ProjectDashboardContext,
  identity: SpeelIdentity,
): () => Promise<void> {
  return async function seed(): Promise<void> {
    console.group("[speel] seed (demo Programs / Tags / Customers / Projects)");
    try {
      // 1. People for the people fields: the Members group's users (not
      // nested groups), or the signed-in user when it has none.
      const { members } = await identity.groups.associated();
      const people = (members ? await identity.groups.members(members) : [])
        .filter((u) => u.PrincipalType === 1 && u.Id != null)
        .map((u) => ({ id: u.Id!, name: u.Title ?? u.LoginName }));
      if (people.length === 0) {
        const me = await identity.users.me();
        if (me.Id != null) people.push({ id: me.Id, name: me.Title ?? "me" });
      }
      const userId: Partial<Record<UserSlot, number>> = {};
      if (people.length > 0)
        for (const [i, slot] of USERS.entries())
          userId[slot] = people[i % people.length]!.id;
      console.log(
        `  people (${members?.Title ?? "no Members group"}):`,
        people.map((p) => p.name).join(", ") || "(none)",
      );

      // 2. Programs + Tags (idempotent by Title).
      const programId = await ensureLookups(
        ctx,
        ctx.programs,
        Programs,
        PROGRAMS,
      );
      const tagId = await ensureLookups(ctx, ctx.tags, Tags, TAGS);

      // 2b. Customers (idempotent by Title; ContactName set on create only).
      const customerByTitle = new Map<string, Customer>();
      for (const c of await ctx.customers.toArrayAsync())
        if (c.Title) customerByTitle.set(c.Title, c);
      let customersAdded = false;
      for (const seed of CUSTOMERS) {
        if (customerByTitle.has(seed.Title)) continue;
        const c = new Customer();
        c.Title = seed.Title;
        c.ContactName = seed.ContactName;
        ctx.customers.add(c);
        customerByTitle.set(seed.Title, c);
        customersAdded = true;
      }
      if (customersAdded) await ctx.saveChangesAsync();

      // 2c. Each set-up customer's own program and project, in its folders.
      const { seeded, skipped } = await seedCustomerProjectsAsync(
        ctx,
        identity,
      );
      if (seeded.length)
        console.log(`  customer projects for: ${seeded.join(", ")}.`);
      if (skipped.length)
        console.log(
          `  skipped ${skipped.join(", ")}: set up their access on Admin (Customer access) first.`,
        );

      // 3. Projects (idempotent by Title).
      const existing = new Set(
        (await ctx.projects.toArrayAsync()).map((p) => p.Title),
      );
      let created = 0;
      for (const s of PROJECTS) {
        if (existing.has(s.Title)) continue;
        const p = new Project();
        p.Title = s.Title;
        p.Status = s.Status;
        p.Priority = s.Priority;
        p.Budget = s.Budget;
        p.IsPublic = true;
        p.DueDate = new Date(Date.now() + s.daysOut * 86_400_000);
        p.StartDate = new Date(Date.now() - 14 * 86_400_000);
        if (userId[s.owner] != null) p.OwnerId = userId[s.owner]!;
        const reviewers = [
          ...new Set(s.reviewers.map((r) => userId[r])),
        ].filter((id): id is number => id != null);
        if (reviewers.length) p.ReviewersId = reviewers;
        if (programId[s.program] != null) p.ProgramId = programId[s.program]!;
        const tagIds = s.tags
          .map((t) => tagId[t])
          .filter((id): id is number => id != null);
        if (tagIds.length) p.TagsId = tagIds;
        ctx.projects.add(p);
        created++;
      }
      await ctx.saveChangesAsync();
      console.log(
        `  created ${created} project(s); ${PROJECTS.length - created} already existed.`,
      );

      // 4. Workspaces: an Objective, tasks and milestones for each seeded project that has
      // none yet (idempotent per project and per kind).
      const seededTitles = new Set(PROJECTS.map((s) => s.Title));
      const withTasks = new Set(
        (await ctx.tasks.toArrayAsync()).map((t) => t.ProjectId),
      );
      const withMilestones = new Set(
        (await ctx.milestones.toArrayAsync()).map((m) => m.ProjectId),
      );
      let filled = 0;
      for (const p of await ctx.projects.toArrayAsync()) {
        if (!p.Title || !seededTitles.has(p.Title) || p.Id == null) continue;
        const needsTasks = !withTasks.has(p.Id);
        const needsMilestones = !withMilestones.has(p.Id);
        if (!p.Objective || needsTasks || needsMilestones) filled++;
        if (!p.Objective)
          p.Objective = `Deliver ${p.Title} by its due date, within budget.`;
        if (needsTasks)
          for (const t of TASK_SEEDS) {
            const task = new Tasks();
            task.Title = t.Title;
            task.Status = t.Status;
            task.DueDate = inDays(t.daysOut);
            task.EstimateHours = t.hours;
            task.ProjectId = p.Id;
            const who = t.assign ? userId[t.assign] : undefined;
            if (who != null) task.AssignedToId = who;
            ctx.tasks.add(task);
          }
        if (needsMilestones)
          for (const m of MILESTONE_SEEDS) {
            const ms = new Milestone();
            ms.Title = m.Title;
            ms.Status = m.Status;
            ms.PlannedDate = inDays(m.plannedDaysOut);
            if (m.actualDaysOut != null)
              ms.ActualDate = inDays(m.actualDaysOut);
            ms.Significant = m.Significant;
            ms.ProjectId = p.Id;
            ctx.milestones.add(ms);
          }
      }
      await ctx.saveChangesAsync();
      console.log(
        `  filled ${filled} project workspace(s); the rest had theirs.`,
      );

      // 5. Risks for each seeded project that has none yet, then their mitigations — in a
      // second save, once each risk has the Id its mitigations point at.
      const withRisks = new Set(
        (await ctx.risks.toArrayAsync()).map((r) => r.ProjectId),
      );
      const added: { risk: Risk; seed: (typeof RISK_SEEDS)[number] }[] = [];
      for (const p of await ctx.projects.toArrayAsync()) {
        if (!p.Title || !seededTitles.has(p.Title) || p.Id == null) continue;
        if (withRisks.has(p.Id)) continue;
        for (const seed of RISK_SEEDS) {
          const r = new Risk();
          r.Title = seed.Title;
          r.Likelihood = seed.Likelihood;
          r.Impact = seed.Impact;
          r.IsOpen = true;
          r.ProjectId = p.Id;
          const who = seed.owner ? userId[seed.owner] : undefined;
          if (who != null) r.OwnerId = who;
          ctx.risks.add(r);
          added.push({ risk: r, seed });
        }
      }
      if (added.length) {
        await ctx.saveChangesAsync();
        for (const { risk, seed } of added)
          for (const m of seed.mitigations) {
            const mit = new Mitigation();
            mit.Strategy = m.Strategy;
            mit.ActionPlan = m.ActionPlan;
            mit.DueDate = inDays(m.daysOut);
            mit.Status = m.Status;
            mit.RiskId = risk.Id ?? null;
            const who = m.owner ? userId[m.owner] : undefined;
            if (who != null) mit.OwnerId = who;
            ctx.mitigations.add(mit);
          }
        await ctx.saveChangesAsync();
      }
      console.log(`  added ${added.length} risk(s) with their mitigations.`);

      // 6. Monthly statuses for each seeded project that has none yet: its last two months
      // submitted, and — on the first seeded project — a draft for this month.
      const withStatuses = new Set(
        (await ctx.statuses.toArrayAsync()).map((x) => x.ProjectId),
      );
      const thisMonth = monthKey(new Date());
      let statusCount = 0;
      for (const p of await ctx.projects.toArrayAsync()) {
        if (!p.Title || !seededTitles.has(p.Title) || p.Id == null) continue;
        if (withStatuses.has(p.Id)) continue;
        const index = PROJECTS.findIndex((s) => s.Title === p.Title);
        for (const seed of STATUS_SEEDS) {
          const month = addMonths(thisMonth, -seed.monthsBack);
          const st = new ProjectStatus();
          st.Title = statusTitle(p.Title, month);
          st.Month = month;
          st.State = "Submitted";
          st.Rag = RAG_VALUES[(index + seed.monthsBack) % RAG_VALUES.length]!;
          st.PercentComplete = seed.PercentComplete;
          st.KeyUpdate = seed.KeyUpdate;
          st.Progress = seed.Progress;
          st.Issues = seed.Issues;
          st.NextSteps = seed.NextSteps;
          st.ProjectId = p.Id;
          ctx.statuses.add(st);
          statusCount++;
        }
        if (index === 0) {
          const draft = new ProjectStatus();
          draft.Title = statusTitle(p.Title, thisMonth);
          draft.Month = thisMonth;
          draft.State = "Draft";
          draft.PercentComplete = 50;
          draft.Issues = "Waiting on vendor sign-off";
          draft.NextSteps = "Finish the build";
          draft.ProjectId = p.Id;
          ctx.statuses.add(draft);
          statusCount++;
        }
      }
      await ctx.saveChangesAsync();
      console.log(`  added ${statusCount} monthly status(es).`);

      // 7. A finalised month: M-2, through the real finalise (it locks the month's submitted
      // statuses). M-1 (all submitted) and this month (one draft) stay open.
      const finalMonth = addMonths(thisMonth, -2);
      const hasReport = await ctx.reports
        .where((r) => r.Month.eq(finalMonth))
        .anyAsync();
      if (!hasReport) {
        const me = await identity.users.me();
        const outcome = await finaliseMonthAsync(ctx, finalMonth, {
          userId: me.Id ?? null,
        });
        console.log(`  report ${finalMonth}: ${outcome}.`);
      } else console.log(`  report ${finalMonth}: already there.`);
    } finally {
      console.groupEnd();
    }
  };
}
