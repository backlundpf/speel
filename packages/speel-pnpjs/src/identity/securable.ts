// Role assignments, from SharePoint's wire shape to the one @speel/identity reads. The storage
// provider, the identity provider and apps that read the payload themselves all convert here.
import { Principal, type ISourceHandle } from "@speel/core";
import type { ISecurable, RoleAssignment } from "@speel/identity";

type Rec = Record<string, unknown>;

/**
 * Roles SharePoint manages itself. Granting anyone rights to a child securable gives them
 * `Limited Access` on every ancestor, so a comparison that counted these would put nearly every
 * resource in drift, and a plan that revoked one could cut off access below. Pass them to
 * `diffSecurable` and `planOperations` as `ignoreRoles`.
 */
export const SYSTEM_ROLES: readonly string[] = [
  "Limited Access",
  "System.LimitedView",
  "System.LimitedEdit",
];

/** The nested paths role assignments need in both $select and $expand. */
export const ROLE_ASSIGNMENT_PATHS = [
  "RoleAssignments/Member",
  "RoleAssignments/RoleDefinitionBindings",
] as const;

/** The provider source @speel/identity's expand names. It answers an expand, never a query. */
export const ROLE_ASSIGNMENTS_KEY = "roleAssignments";

/** Whether an expand asks for role assignments. */
export function isRoleAssignmentsSource(
  source: ISourceHandle | undefined,
): boolean {
  return source?.kind === "provider" && source.key === ROLE_ASSIGNMENTS_KEY;
}

/** A collection's rows, bare or in verbose OData's `{ results }`; undefined if not expanded. */
function rowsOf(raw: unknown): Rec[] | undefined {
  const rows =
    (raw as { results?: unknown } | null | undefined)?.results ?? raw;
  return Array.isArray(rows) ? (rows as Rec[]) : undefined;
}

function toMember(raw: unknown): Principal {
  const { Id, Title, LoginName, Email, PrincipalType } = (raw ?? {}) as Rec;
  return Object.assign(new Principal(), {
    Id: Id ?? undefined,
    Title: Title ?? undefined,
    LoginName: LoginName ?? undefined,
    Email: Email ?? undefined,
    PrincipalType: PrincipalType ?? undefined,
  });
}

const toRoleAssignment = (row: Rec): RoleAssignment => ({
  member: toMember(row.Member),
  roles: (rowsOf(row.RoleDefinitionBindings) ?? [])
    .map((binding) => binding.Name)
    .filter((name): name is string => typeof name === "string"),
});

/**
 * The permission state in a record read with `RoleAssignments/Member` and
 * `RoleAssignments/RoleDefinitionBindings` expanded and `HasUniqueRoleAssignments` selected.
 * Assignments that were not expanded stay undefined, which the diff refuses: reading them as
 * "nobody holds anything" would plan on a state that was never read.
 */
export function toSecurable(record: Record<string, unknown>): ISecurable {
  const rows = rowsOf(record.RoleAssignments);
  return {
    ...(rows ? { RoleAssignments: rows.map(toRoleAssignment) } : {}),
    HasUniqueRoleAssignments: record.HasUniqueRoleAssignments === true,
  };
}
