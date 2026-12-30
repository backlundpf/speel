// Identity names nothing platform-specific itself: a provider package fills the empty
// interfaces in by augmentation, and names its own stored sources. This stands in for one in
// identity's own tests.
import type { ResolvedResource } from "../src/Permissions/resources.js";

declare module "../src/Roles/roleDefinitions.js" {
  interface RoleKindNames {
    administrator: true;
    reader: true;
    contributor: true;
    guest: true;
  }
}

declare module "../src/providers/IIdentityProvider.js" {
  interface AssociatedGroupNames {
    owners: true;
    members: true;
    visitors: true;
  }
}

/** A stored source by title, whether or not an entity type is mapped to it. */
export const source = (title: string): ResolvedResource => ({
  kind: "source",
  source: { kind: "title", value: title },
});

/** One row of `source(title)`. */
export const rowIn = (title: string, id: number): ResolvedResource => ({
  kind: "row",
  source: { kind: "title", value: title },
  id,
});
