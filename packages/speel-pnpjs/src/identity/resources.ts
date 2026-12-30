// SharePoint's names for the resources @speel/identity addresses. They only build its neutral
// descriptors, so identity needs no resource kinds of SharePoint's own.
import type { ResolvedResource } from "@speel/identity";

/** The web itself. */
export const web = (): ResolvedResource => ({ kind: "root" });

/** A list by title, whether or not an entity type is mapped to it. */
export const list = (title: string): ResolvedResource => ({
  kind: "source",
  source: { kind: "title", value: title },
});

/** One item of a list, by the list's title. A folder is an item too. */
export const itemIn = (listTitle: string, id: number): ResolvedResource => ({
  kind: "row",
  source: { kind: "title", value: listTitle },
  id,
});
