import type { AssociatedGroups, PermissionKind } from "@speel/identity";

// With @speel/pnpjs in the compilation, SharePoint's names join identity's.

const sp: PermissionKind = "viewListItems";
const neutral: PermissionKind = "update";
void sp;
void neutral;

// @ts-expect-error a typo is still an error
const typo: PermissionKind = "viewListItem";
void typo;

// @ts-expect-error — masks are not permissions; they would test as nonsense.
const mask: PermissionKind = "fullMask";
void mask;

// @ts-expect-error — SharePoint's casing is PascalCase; ours is camel, and only ours is valid.
const pascal: PermissionKind = "AddListItems";
void pascal;

declare const groups: AssociatedGroups;
void [groups.owners, groups.members, groups.visitors];

// @ts-expect-error — only the groups SharePoint names.
void groups.approvers;
