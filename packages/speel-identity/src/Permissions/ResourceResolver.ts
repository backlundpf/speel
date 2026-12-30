import {
  InvalidOperationException,
  type DbContext,
  type EntityCtor,
  type IListHandle,
} from "@speel/core";
import type { ResolvedResource, ResourceRef } from "./resources.js";

type ResourceDescriptor = Extract<ResourceRef, { kind: string }>;

/**
 * Descriptors are plain objects; entities are instances of their class. The prototype has to
 * be checked, because an entity may well have a `kind` column of its own. The permission hooks
 * in @speel/react (`resourceDeps`, useIdentity) draw the same line; keep the two in step.
 */
function isDescriptor(ref: ResourceRef): ref is ResourceDescriptor {
  if (Object.getPrototypeOf(ref) !== Object.prototype) return false;
  const { kind } = ref as { kind?: unknown };
  return kind === "root" || kind === "source" || kind === "row";
}

/**
 * Turns a resource into the source and id the provider needs.
 *
 * Synchronous, because everything it needs is already in the model — which is what lets
 * `permissions.for(entity)` be an ordinary expression rather than something to await.
 */
export class ResourceResolver {
  constructor(private readonly db: DbContext) {}

  resolve(ref: ResourceRef): ResolvedResource {
    // The types rule this out, but answering for the root instead would hand a row that has
    // not loaded the permissions of everything.
    if (ref === undefined || ref === null) {
      throw new InvalidOperationException(
        "The resource is undefined. Omit the argument or pass root() to mean the root; " +
          "otherwise wait until the row has loaded.",
      );
    }
    if (typeof ref === "function") {
      return { kind: "source", source: this.#sourceOf(ref) };
    }
    if (isDescriptor(ref)) {
      if (ref.kind === "root") return ref;
      if (ref.kind === "row") {
        const missing =
          ref.source === undefined
            ? "type"
            : ref.id === undefined
              ? "id"
              : undefined;
        if (missing !== undefined) {
          throw new InvalidOperationException(
            `This row's ${missing} is undefined. Wait until it is known before asking about it.`,
          );
        }
      }
      const source =
        typeof ref.source === "function"
          ? this.#sourceOf(ref.source)
          : ref.source;
      return ref.kind === "source"
        ? { kind: "source", source }
        : { kind: "row", source, id: ref.id };
    }

    const type = ref.constructor as EntityCtor;
    const source = this.#sourceOf(type);
    if (ref.Id === undefined) {
      throw new InvalidOperationException(
        `This ${type.name} has no Id yet. Save it before setting permissions on it.`,
      );
    }
    return { kind: "row", source, id: ref.Id };
  }

  #sourceOf(type: EntityCtor): IListHandle {
    const entityType = this.db.model.findEntityType(type);
    if (entityType === undefined) {
      throw new InvalidOperationException(
        `${type.name} is not registered on this context, so it has nothing to secure.`,
      );
    }
    if (entityType.source.kind !== "list") {
      throw new InvalidOperationException(
        `${type.name} is not mapped to a list, so it has no permissions of its own.`,
      );
    }
    return entityType.source.list;
  }
}
