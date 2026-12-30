import type { IListHandle } from "@speel/core";
import type {
  ISecurable,
  RoleAssignment,
} from "../Permissions/permissionTypes.js";
import { SECURABLE_EXPAND } from "../Permissions/securableExpand.js";

/**
 * The fake-provider surface this helper needs — structurally
 * `FakeStorageProvider` from `@speel/core/testing`.
 */
export interface SecurableSeedTarget {
  seedExpandPayload(
    list: IListHandle,
    itemId: number,
    navColumn: string,
    payload: unknown,
  ): void;
}

/**
 * State one row's permission snapshot: seeds what a storage provider answers the securable
 * expand with, so an entity read through `.expand((x) => x.RoleAssignments)` exercises the
 * real materializer. A row with nothing seeded inherits and holds nothing.
 *
 * The item must already exist in the fake — state is seeded onto it, not created.
 */
export function seedSecurable(
  provider: SecurableSeedTarget,
  list: IListHandle,
  itemId: number,
  state: { unique?: boolean; assignments: readonly RoleAssignment[] },
): void {
  const payload: ISecurable = {
    RoleAssignments: [...state.assignments],
    HasUniqueRoleAssignments: state.unique === true,
  };
  provider.seedExpandPayload(list, itemId, SECURABLE_EXPAND, payload);
}
