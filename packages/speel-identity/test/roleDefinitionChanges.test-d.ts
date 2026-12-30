import type { RoleDefinitionChanges } from "../src/index.js";

// A replacement set on its own.
const replace: RoleDefinitionChanges = { permissions: ["read"] };
// A delta on its own.
const delta: RoleDefinitionChanges = {
  add: ["read"],
  remove: ["managePermissions"],
};
// Display fields with either.
const both: RoleDefinitionChanges = {
  name: "Reviewer",
  add: ["read"],
};
// Display fields alone.
const neither: RoleDefinitionChanges = { description: "just words" };

// @ts-expect-error — a replacement and a delta in one call has no meaning.
const invalid: RoleDefinitionChanges = {
  permissions: ["read"],
  add: ["managePermissions"],
};

export type { RoleDefinitionChanges };
export { replace, delta, both, neither, invalid };
