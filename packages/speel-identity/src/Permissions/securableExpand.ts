import type { SpecialExpand } from "@speel/core";
import type { ISecurable } from "./permissionTypes.js";
import { toPrincipal } from "../Principals/mapPrincipal.js";

/** The securable snapshot's expandable name on SpeelEntity. */
export const SECURABLE_EXPAND = "RoleAssignments";

/**
 * The securable snapshot: one opt-in that loads the whole permission state of a row.
 *
 * The expand names a provider source; how that is read is the storage provider's business. It
 * answers with one `ISecurable` in the record under `RoleAssignments` — both members, because
 * an assignments list without the unique flag is a half-answer: the flag is what decides
 * whether an apply must break inheritance first. Registered by
 * `IdentityDbContext.onModelCreating`, so extending that context is the whole opt-in.
 */
export function securableExpand(): SpecialExpand {
  return {
    navName: SECURABLE_EXPAND,
    spec: () => ({
      navName: SECURABLE_EXPAND,
      fields: [],
      source: { kind: "provider", key: "roleAssignments" },
      materialize: (target, record): void => {
        const loaded = loadedSecurable(
          record[SECURABLE_EXPAND] as ISecurable | undefined,
        );
        // Assigned even when undefined: a tracked entity may still hold an earlier read's.
        target.RoleAssignments = loaded.RoleAssignments;
        target.HasUniqueRoleAssignments = loaded.HasUniqueRoleAssignments;
      },
    }),
  };
}

/**
 * A provider's answer, with every `member` a `Principal`. No answer at all is a securable that
 * inherits and holds nothing. A member the answer lacks stays `undefined`, which means not
 * loaded: the diff refuses that, where a default would read as "nobody holds anything" or
 * "inherits".
 */
export function loadedSecurable(answer: ISecurable | undefined): ISecurable {
  if (answer === undefined) {
    return { RoleAssignments: [], HasUniqueRoleAssignments: false };
  }
  const { RoleAssignments: assignments, HasUniqueRoleAssignments: unique } =
    answer;
  return {
    ...(assignments && {
      RoleAssignments: assignments.map((a) => ({
        member: toPrincipal({ ...a.member }),
        roles: [...a.roles],
      })),
    }),
    ...(typeof unique === "boolean" && { HasUniqueRoleAssignments: unique }),
  };
}
