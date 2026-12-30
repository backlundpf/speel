import {
  sourceKey,
  type EntityCtor,
  type IEntity,
  type IListHandle,
} from "@speel/core";

/**
 * What a permission applies to: everything the context reaches, one stored source, or one row.
 *
 * An entity type stands for its source and an entity for its row, so the usual resource is
 * something the caller already holds. Their source and id are resolved later, which is the
 * same late-resolution rule references follow and what lets a staged change refer to something
 * the same batch is about to create.
 */
export type ResourceRef =
  | { readonly kind: "root" }
  | { readonly kind: "source"; readonly source: IListHandle | EntityCtor }
  | {
      readonly kind: "row";
      readonly source: IListHandle | EntityCtor;
      readonly id: number;
    }
  | EntityCtor
  | IEntity;

/** What the provider sees: types and entities have been resolved to a source and an id. */
export type ResolvedResource =
  | { readonly kind: "root" }
  | { readonly kind: "source"; readonly source: IListHandle }
  | {
      readonly kind: "row";
      readonly source: IListHandle;
      readonly id: number;
    };

/** Everything: the default scope for a permission question. */
export const root = (): ResolvedResource => ({ kind: "root" });

/** One row, for a caller that has its id and not the entity. */
export const row = (type: EntityCtor, id: number): ResourceRef => ({
  kind: "row",
  source: type,
  id,
});

/**
 * Stable identity, for grouping a save's operations and for keying permission caches.
 *
 * A list bound by id and the same list named by title have different keys, so address a list
 * one way within a save, or its operations are not ordered together.
 */
export function resourceKey(resource: ResolvedResource): string {
  switch (resource.kind) {
    case "root":
      return "root";
    case "source":
      return sourceKey(resource.source);
    case "row":
      // Prefixed, because a title can itself end in a colon and a number.
      return `row:${sourceKey(resource.source)}:${resource.id}`;
  }
}
