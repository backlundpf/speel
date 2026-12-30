// Role assignments, from SharePoint's wire shape to the one @speel/identity reads. The storage
// provider, the identity provider and apps that read the payload themselves all convert here.
import { Principal, type ISourceHandle } from "@speel/core";
import type { ISecurable, RoleAssignment } from "@speel/identity";

type Rec = Record<string, unknown>;

/**
 * Roles SharePoint manages itself. Granting anyone rights to a child securable gives them
 * `Limited Access` on the ancestors, or its variant `Web-Only Limited Access` on the web, so a
 * comparison that counted these would put nearly every resource in drift, and a plan that
 * revoked one could cut off access below. Pass them to `diffSecurable` and `planOperations` as
 * `ignoreRoles`.
 */
export const SYSTEM_ROLES: readonly string[] = [
  "Limited Access",
  "Web-Only Limited Access",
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

/** One holder and their role names; undefined unless every name was read. */
function toRoleAssignment(row: Rec): RoleAssignment | undefined {
  const roles = rowsOf(row.RoleDefinitionBindings)?.map((b) => b.Name);
  return roles?.every((name) => typeof name === "string")
    ? { member: toMember(row.Member), roles }
    : undefined;
}

/**
 * The permission state in a record read with `RoleAssignments/Member` and
 * `RoleAssignments/RoleDefinitionBindings` expanded and `HasUniqueRoleAssignments` selected.
 * Whatever the record does not fully answer stays undefined, which the diff refuses: a holder
 * read without their roles would look like one who holds nothing, and a missing flag like a
 * resource that inherits.
 */
export function toSecurable(record: Record<string, unknown>): ISecurable {
  const assignments = rowsOf(record.RoleAssignments)?.map(toRoleAssignment);
  const unique = record.HasUniqueRoleAssignments;
  return {
    ...(assignments?.every((a) => a !== undefined) && {
      RoleAssignments: assignments,
    }),
    ...(typeof unique === "boolean" && { HasUniqueRoleAssignments: unique }),
  };
}
