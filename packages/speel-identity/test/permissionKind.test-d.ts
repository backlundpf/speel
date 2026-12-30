import type { PermissionKind } from "../src/index.js";

// The vocabulary IS a type — it is erased at runtime, so only the compiler enforces it.
// Identity alone knows the neutral names; a provider package adds its platform's own.

const ok: PermissionKind = "update";
const admin: PermissionKind = "managePermissions";
void ok;
void admin;

// @ts-expect-error SharePoint's names come from its provider package
const no: PermissionKind = "viewListItems";
void no;

// @ts-expect-error — names, not invented ones.
const friendly: PermissionKind = "write";
void friendly;
