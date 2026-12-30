import type { IExpandSpec } from "./IncludeNode.js";

/**
 * A model-registered expandable that is not an FK navigation: it names the source the
 * provider answers from, whose reading is the provider's business, and owns its own
 * materialization. `Query.expand()` consults the registry by selector name before the
 * navigation machinery, and `Materialize` runs `spec().materialize` instead of nav
 * attachment.
 *
 * Core knows only that such handlers exist — what they load is the registrant's business
 * (e.g. @speel/identity registers the securable snapshot under `RoleAssignments`).
 */
export interface SpecialExpand {
  navName: string;
  /** The full clause, including the `materialize` callback carried on the spec. */
  spec(): IExpandSpec;
}
