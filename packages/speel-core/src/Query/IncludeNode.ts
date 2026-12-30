import type { ISourceHandle } from "../providers/ISharePointProvider.js";

export interface IIncludeNode {
  readonly navName: string;
  readonly children: IIncludeNode[]; // not readonly: thenInclude appends
}

export interface IExpandSpec {
  readonly navName: string;
  readonly fields: readonly string[]; // child fields → `${navName}/${field}` (may be empty)
  /**
   * Set by a registered SpecialExpand: what the provider answers from. A navigation's
   * expand leaves it out, because its target entity already has a source.
   */
  readonly source?: ISourceHandle;
  /**
   * Present on specs produced by a registered SpecialExpand: materializes the clause's
   * payload, which the provider puts in the record under `navName`, instead of the
   * navigation machinery.
   */
  readonly materialize?: (
    target: Record<string, unknown>,
    record: Record<string, unknown>,
  ) => void;
}
