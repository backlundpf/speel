// Plain data, no speel imports.

/** The statuses of a project still under way: the portfolio's default view, the risk
 *  register and the monthly report all count these as open. */
export const OPEN_PROJECT_STATUSES = ["Planning", "Active", "On Hold"] as const;

export const isOpenProject = (status: string | null | undefined): boolean =>
  (OPEN_PROJECT_STATUSES as readonly unknown[]).includes(status);
