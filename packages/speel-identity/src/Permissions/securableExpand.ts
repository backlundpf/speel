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
        Object.assign(
          target,
          loadedSecurable(record[SECURABLE_EXPAND] as ISecurable | undefined),
        );
      },
    }),
  };
}

/**
 * A provider's answer as the state of a securable that has been read: both members set, every
 * `member` a `Principal`. An absent answer inherits and holds nothing; `undefined` members are
 * kept for a securable nobody read.
 */
export function loadedSecurable(answer: ISecurable | undefined): ISecurable {
  return {
    RoleAssignments: (answer?.RoleAssignments ?? []).map((a) => ({
      member: toPrincipal({ ...a.member }),
      roles: [...a.roles],
    })),
    HasUniqueRoleAssignments: answer?.HasUniqueRoleAssignments === true,
  };
}
