import type { Principal } from "@speel/core";
import type { PlannedOperation } from "../src/index.js";

declare const ada: Principal;

const grant: PlannedOperation = { kind: "grant", principal: ada, role: "Read" };
// @ts-expect-error — a grant names a principal and a role.
const bare: PlannedOperation = { kind: "grant" };
const broken: PlannedOperation = {
  kind: "break",
  // @ts-expect-error — a break names neither.
  principal: ada,
  role: "Read",
};

// What a confirmation dialog does: handle the two bare kinds, then read the fields.
function describe(op: PlannedOperation): string {
  if (op.kind === "break") return "break";
  if (op.kind === "reset") return "reset";
  const title: string | undefined = op.principal?.Title;
  const role: string = op.role;
  return `${title ?? ""} ${role}`;
}

// Reading a field without checking the kind first is an error, not `undefined`.
function unnarrowed(op: PlannedOperation): unknown {
  // @ts-expect-error — `role` exists only on a grant or a revoke.
  return op.role;
}

export { grant, bare, broken, describe, unnarrowed };
