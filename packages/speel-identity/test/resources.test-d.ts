import {
  root,
  row,
  type AuthorizationService,
  type PermissionManager,
  type UserRef,
} from "../src/index.js";

// A row that has not loaded must not be answered as if the root were asked about, so leaving
// the resource out and passing `undefined` are different calls, and only the first compiles.

class Contract {
  Id?: number;
  Title?: string;
}

declare const auth: AuthorizationService;
declare const permissions: PermissionManager;
declare const contract: Contract;
declare const maybe: Contract | undefined;
declare const maybeUser: UserRef | undefined;

void auth.hasPermission("read");
void auth.effectivePermissions();
void auth.authorize("Publish");

void auth.hasPermission("update", Contract);
void auth.hasPermission("update", contract);
void auth.hasPermission("update", row(Contract, 7));
void auth.hasPermission("update", root());
void auth.hasPermission("update", contract, "ada");
void auth.effectivePermissions(contract);
void auth.authorize("Publish", contract, "ada");
// An undefined user is the current user, which is who a caller without one means.
void auth.hasPermission("update", contract, maybeUser);
void auth.effectivePermissions(contract, maybeUser);
void auth.authorize("Publish", contract, maybeUser);
void permissions.for(Contract);
void permissions.for(contract);

// @ts-expect-error a row that may not have loaded is not a resource
void auth.hasPermission("update", maybe);
// @ts-expect-error a row that may not have loaded is not a resource
void auth.effectivePermissions(maybe);
// @ts-expect-error a row that may not have loaded is not a resource
void auth.authorize("Publish", maybe);
// @ts-expect-error a row that may not have loaded is not a resource
void permissions.for(maybe);
// @ts-expect-error an unknown kind is neither a descriptor nor an entity
void permissions.for({ kind: "web" });
