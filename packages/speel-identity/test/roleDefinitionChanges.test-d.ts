import type { RoleDefinitionChanges } from "../src/index.js";

// A replacement set on its own.
const replace: RoleDefinitionChanges = { permissions: ["viewListItems"] };
// A delta on its own.
const delta: RoleDefinitionChanges = {
  add: ["viewListItems"],
  remove: ["manageWeb"],
};
// Display fields with either.
const both: RoleDefinitionChanges = {
  name: "Reviewer",
  add: ["viewListItems"],
};
// Display fields alone.
const neither: RoleDefinitionChanges = { description: "just words" };

// @ts-expect-error — a replacement and a delta in one call has no meaning.
const invalid: RoleDefinitionChanges = {
  permissions: ["viewListItems"],
  add: ["manageWeb"],
};

export type { RoleDefinitionChanges };
export { replace, delta, both, neither, invalid };
