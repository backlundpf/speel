// src/identity/SharePointIdentityProvider.ts — the PnPjs-backed IIdentityProvider.
// All @speel/identity imports are type-only (that package is an optional peer). A value
// import would make identity a hard dependency of every @speel/pnpjs consumer, including
// the ones that never ask who the user is.
import "@pnp/sp/webs/index.js";
import "@pnp/sp/lists/index.js";
import "@pnp/sp/items/index.js";
import "@pnp/sp/batching.js";
import "@pnp/sp/security/index.js";
import "@pnp/sp/site-users/web.js";
import "@pnp/sp/site-groups/web.js";
import "@pnp/sp/profiles/index.js";
import type { SPFI } from "@pnp/sp";
import type { Queryable } from "@pnp/queryable";
import type {
  IBasePermissions,
  IRoleDefinitionInfo,
} from "@pnp/sp/security/index.js";
import type {
  AssociatedGroupRecords,
  IIdentityProvider,
  IdentityBatchOperation,
  IdentityBatchResult,
  ISecurable,
  PermissionKind,
  ResolvedResource,
  RoleDefinitionSpec,
  RoleDefinitionCloneSpec,
  RoleDefinitionChanges,
  RoleKind,
} from "@speel/identity";
import { BATCH_REQUEST_LIMIT } from "../batchLimits.js";
import { kindsIn, maskFor, withKinds } from "./permissionMask.js";
import { toRoleRecord } from "./roleKind.js";
import { ROLE_ASSIGNMENT_PATHS, toSecurable } from "./securable.js";
import { searchDirectoryUsers, type GraphGet } from "./graphPeopleSearch.js";

type Rec = Record<string, unknown>;

/**
 * The people picker's own vocabulary — DisplayText, Key, EntityData — mapped onto the shape
 * every other read in this seam returns. Doing it here rather than in identity keeps the
 * endpoint's quirks inside the package that chose the endpoint.
 */
const PRINCIPAL_TYPE: Record<string, number> = {
  User: 1,
  DL: 2,
  SecGroup: 4,
  SPGroup: 8,
};

interface PickerEntity {
  DisplayText?: string;
  Key?: string;
  EntityType?: string;
  EntityData?: { Email?: string; SPUserID?: string; SPGroupID?: string };
}

function fromPickerEntity(entity: PickerEntity): Rec {
  const data = entity.EntityData ?? {};
  const rec: Rec = {};
  // SPUserID for people, SPGroupID for groups; a picker hit for someone who has never visited
  // the site has neither, and stays id-less until ensure() provisions them.
  const rawId = data.SPUserID ?? data.SPGroupID;
  const id = rawId !== undefined ? Number.parseInt(rawId, 10) : Number.NaN;
  if (!Number.isNaN(id)) rec.Id = id;
  if (entity.DisplayText !== undefined) rec.Title = entity.DisplayText;
  if (entity.Key !== undefined) rec.LoginName = entity.Key;
  if (data.Email !== undefined) rec.Email = data.Email;
  const principalType =
    entity.EntityType !== undefined
      ? PRINCIPAL_TYPE[entity.EntityType]
      : undefined;
  if (principalType !== undefined) rec.PrincipalType = principalType;
  return rec;
}

/**
 * A group record from `web/siteGroups` or its neighbours, which omit `PrincipalType` and return
 * nothing but SharePoint groups. Stamping it here makes a group from these reads agree with the
 * same group read through `ctx.siteGroups`.
 */
const asGroup = (rec: Rec): Rec => ({ ...rec, PrincipalType: 8 });

export type { GraphGet, GraphGetRequest } from "./graphPeopleSearch.js";

export interface SharePointIdentityProviderOptions {
  /**
   * A second people-search source: Microsoft Graph (Entra ID users), merged after the
   * people picker. Omit it and search is the people picker alone.
   */
  graph?: GraphGet;
}

const loginKey = (rec: Rec): string | undefined =>
  typeof rec.LoginName === "string" ? rec.LoginName.toLowerCase() : undefined;

export class SharePointIdentityProvider implements IIdentityProvider {
  /** SharePoint gives the caller Full Control on a no-copy break so nobody is locked out midway. */
  readonly callerRoleOnBreak: RoleKind = "administrator";
  readonly #graph: GraphGet | undefined;

  constructor(
    private readonly sp: SPFI,
    options: SharePointIdentityProviderOptions = {},
  ) {
    this.#graph = options.graph;
  }

  async getCurrentUserAsync(): Promise<Rec> {
    return await this.sp.web.currentUser();
  }

  /** `web.ensureUser` answers with the site-user record itself (PnPjs v4), already in model spelling. */
  async ensureUserAsync(loginName: string): Promise<Rec> {
    return (await this.sp.web.ensureUser(loginName)) as unknown as Rec;
  }

  async getUserGroupsAsync(userId: number): Promise<Rec[]> {
    return ((await this.sp.web.getUserById(userId).groups()) as Rec[]).map(
      asGroup,
    );
  }

  async getRoleDefinitionsAsync(): Promise<Rec[]> {
    return ((await this.sp.web.roleDefinitions()) as Rec[]).map(toRoleRecord);
  }

  async createRoleDefinitionAsync(spec: RoleDefinitionSpec): Promise<Rec> {
    const added = await this.sp.web.roleDefinitions.add(
      spec.name,
      spec.description ?? "",
      spec.order ?? 0,
      maskFor(spec.permissions),
    );
    return toRoleRecord(added.data as Rec);
  }

  /**
   * A clone IS the source's mask: it is read here rather than in identity, which has no
   * vocabulary for masks and should not grow one.
   */
  async cloneRoleDefinitionAsync(
    sourceId: number,
    spec: RoleDefinitionCloneSpec,
  ): Promise<Rec> {
    const source = (await this.sp.web.roleDefinitions.getById(
      sourceId,
    )()) as Rec & { BasePermissions: IBasePermissions };
    const added = await this.sp.web.roleDefinitions.add(
      spec.name,
      spec.description ?? "",
      spec.order ?? 0,
      withKinds(source.BasePermissions, spec),
    );
    return toRoleRecord(added.data as Rec);
  }

  async updateRoleDefinitionAsync(
    id: number,
    changes: RoleDefinitionChanges,
  ): Promise<Rec> {
    const definition = this.sp.web.roleDefinitions.getById(id);
    const props: Rec = {};
    if (changes.name !== undefined) props.Name = changes.name;
    if (changes.description !== undefined)
      props.Description = changes.description;
    if (changes.order !== undefined) props.Order = changes.order;
    if (changes.permissions !== undefined) {
      props.BasePermissions = maskFor(changes.permissions);
    } else if (changes.add !== undefined || changes.remove !== undefined) {
      const current = (await definition()) as Rec & {
        BasePermissions: IBasePermissions;
      };
      props.BasePermissions = withKinds(current.BasePermissions, changes);
    }
    await definition.update(props as Partial<IRoleDefinitionInfo>);
    // SharePoint's MERGE answers with next to nothing, so read back: the caller is handed
    // the definition as it now stands, which is what every other write here returns.
    return toRoleRecord((await definition()) as Rec);
  }

  async deleteRoleDefinitionAsync(id: number): Promise<void> {
    await this.sp.web.roleDefinitions.getById(id).delete();
  }

  async getAssociatedGroupsAsync(): Promise<AssociatedGroupRecords> {
    // One expanded read rather than three fetches off web.associatedOwnerGroup and friends.
    // SharePoint omits or nulls the ones the web does not have, which is what makes the
    // nullability real rather than defensive.
    const web = (await this.sp.web.expand(
      "AssociatedOwnerGroup",
      "AssociatedMemberGroup",
      "AssociatedVisitorGroup",
    )()) as {
      AssociatedOwnerGroup?: Rec | null;
      AssociatedMemberGroup?: Rec | null;
      AssociatedVisitorGroup?: Rec | null;
    };

    const group = (rec: Rec | null | undefined) => (rec ? asGroup(rec) : null);
    return {
      owners: group(web.AssociatedOwnerGroup),
      members: group(web.AssociatedMemberGroup),
      visitors: group(web.AssociatedVisitorGroup),
    };
  }

  async createGroupAsync(title: string, description?: string): Promise<Rec> {
    const created = await this.sp.web.siteGroups.add({
      Title: title,
      ...(description !== undefined ? { Description: description } : {}),
    });
    // PnP types this as ISiteGroupInfo — an interface, which gets no implicit index
    // signature, so it is not assignable to Rec. Spreading yields an anonymous object
    // type, which does. A cast would work too and would hide a genuine shape change.
    return asGroup({ ...created });
  }

  /**
   * SP.Group.SetUserAsOwner takes any principal id, a group's included — which is how a
   * group comes to be owned by the site's Owners group rather than by whoever created it.
   */
  async setGroupOwnerAsync(
    groupId: number,
    ownerPrincipalId: number,
  ): Promise<void> {
    await this.sp.web.siteGroups
      .getById(groupId)
      .setUserAsOwner(ownerPrincipalId);
  }

  /**
   * The people picker, plus — when a Graph source is configured — a directory search that
   * finds a person by every word typed, in any order ("Smith, John", "Smi Jo"), or by the
   * start of their login or address. The picker's ranking comes first; directory hits it
   * did not return follow, de-duplicated by login, and `maxResults` caps the merge.
   *
   * The sources run concurrently. A failed directory search (most often the Graph permission
   * not yet approved) leaves the picker's answer standing rather than breaking the picker.
   */
  async searchPrincipalsAsync(
    query: string,
    maxResults: number,
  ): Promise<Rec[]> {
    const picker = this.sp.profiles
      .clientPeoplePickerSearchUser({
        QueryString: query,
        MaximumEntitySuggestions: maxResults,
      })
      .then((results) => (results as PickerEntity[]).map(fromPickerEntity));
    if (this.#graph === undefined) return await picker;

    const directory = searchDirectoryUsers(
      this.#graph,
      query,
      maxResults,
    ).catch((): Rec[] => []);
    const [fromPicker, fromDirectory] = await Promise.all([picker, directory]);

    const seen = new Set(
      fromPicker.map(loginKey).filter((k): k is string => k !== undefined),
    );
    const merged = [...fromPicker];
    for (const rec of fromDirectory) {
      const key = loginKey(rec);
      if (key === undefined || seen.has(key)) continue;
      seen.add(key);
      merged.push(rec);
    }
    return merged.slice(0, maxResults);
  }

  // ---- permissions -------------------------------------------------------------------

  /**
   * A securable for READING permission state: never from the HTTP cache. PnP sends GETs with
   * `cache: "no-cache"`, so the browser revalidates by ETag — and an item's or list's ETag
   * tracks its content version, which a permission change does not bump. SharePoint answers
   * 304 and the browser serves the state from before the change.
   */
  #fresh(resource: ResolvedResource) {
    return this.#securable(this.sp, resource).using(NoStore());
  }

  /**
   * SharePoint's securables share one interface, so every permission method below is a line
   * on top of this. The security selector import above is what puts those methods there.
   * Takes the SPFI to build against, because a batched scope is a different instance.
   */
  #securable(sp: SPFI, resource: ResolvedResource) {
    if (resource.kind === "root") return sp.web;
    const { source } = resource;
    const list =
      source.kind === "title"
        ? sp.web.lists.getByTitle(source.value)
        : sp.web.lists.getById(source.value);
    return resource.kind === "source" ? list : list.items.getById(resource.id);
  }

  /**
   * One $batch per BATCH_REQUEST_LIMIT operations, each sent and judged before the next is
   * built: PnPjs binds a request to its batch when it is invoked, so a later chunk's requests
   * must not exist until it is known that they should be sent.
   */
  async executeBatchAsync(
    ops: readonly IdentityBatchOperation[],
    options: { readonly signal?: AbortSignal } = {},
  ): Promise<readonly IdentityBatchResult[]> {
    const results: IdentityBatchResult[] = [];
    let lost = false;
    for (let i = 0; i < ops.length; i += BATCH_REQUEST_LIMIT) {
      // After a lost chunk nothing more may go: if it held a break, a later grant would land
      // on the parent.
      if (lost || options.signal?.aborted) {
        for (const { clientToken } of ops.slice(i)) {
          results.push({ kind: "notSent", clientToken });
        }
        break;
      }
      const chunk = ops.slice(i, i + BATCH_REQUEST_LIMIT);
      const [sp2, execute] = this.sp.batched({
        maxRequests: BATCH_REQUEST_LIMIT,
      });
      // Both handlers go on now, because a lost chunk's promises are abandoned below.
      const settled = chunk.map((op) =>
        this.#send(sp2, op).then(
          (): IdentityBatchResult => ({
            kind: "success",
            clientToken: op.clientToken,
          }),
          (err: unknown): IdentityBatchResult => ({
            kind: "failure",
            clientToken: op.clientToken,
            ...errorDetail(err),
          }),
        ),
      );
      const batchErr = await execute().then(
        () => null,
        (err: unknown) => err ?? new Error("The batch request failed."),
      );
      if (batchErr === null) {
        results.push(...(await Promise.all(settled)));
        continue;
      }
      // When the $batch POST itself fails, PnPjs never settles the requests in it, so
      // awaiting `settled` would hang.
      lost = true;
      const { body } = errorDetail(batchErr);
      for (const { clientToken } of chunk) {
        results.push({ kind: "unknown", clientToken, body });
      }
    }
    return results;
  }

  /** Invokes its request before returning, which is what enrolls it in `sp`'s batch. */
  async #send(sp: SPFI, op: IdentityBatchOperation): Promise<void> {
    switch (op.kind) {
      case "addGroupMember":
        await sp.web.siteGroups.getById(op.groupId).users.add(op.loginName);
        return;
      case "removeGroupMember":
        await sp.web.siteGroups.getById(op.groupId).users.removeById(op.userId);
        return;
      case "breakInheritance":
        await this.#securable(sp, op.resource).breakRoleInheritance(
          op.copyExisting,
          op.resetDescendants,
        );
        return;
      case "resetInheritance":
        await this.#securable(sp, op.resource).resetRoleInheritance();
        return;
      case "grant":
        await this.#securable(sp, op.resource).roleAssignments.add(
          op.principalId,
          op.roleDefinitionId,
        );
        return;
      case "revoke":
        await this.#securable(sp, op.resource).roleAssignments.remove(
          op.principalId,
          op.roleDefinitionId,
        );
        return;
      default: {
        // Falling through would resolve, and be reported as a success.
        const unsupported: never = op;
        throw new Error(
          `Cannot send this operation: ${JSON.stringify(unsupported)}`,
        );
      }
    }
  }

  async getEffectivePermissionsAsync(
    resource: ResolvedResource,
    loginName?: string,
  ): Promise<ReadonlySet<PermissionKind>> {
    const securable = this.#fresh(resource);
    const mask =
      loginName === undefined
        ? await securable.getCurrentUserEffectivePermissions()
        : await securable.getUserEffectivePermissions(loginName);
    return kindsIn(mask);
  }

  /**
   * The unique flag and every assignment with its member and roles, in one request — the paths
   * an entity's `RoleAssignments` expand sends, converted by the same function.
   */
  async getSecurableAsync(resource: ResolvedResource): Promise<ISecurable> {
    const rec: unknown = await this.#fresh(resource)
      .select("HasUniqueRoleAssignments", ...ROLE_ASSIGNMENT_PATHS)
      .expand(...ROLE_ASSIGNMENT_PATHS)();
    return toSecurable(rec as Rec);
  }
}

/**
 * PnP throws HttpRequestError-ish objects; keep the status and the most readable message.
 * Duplicated from SharePointProvider rather than shared — small enough that a new export
 * across the seam is not yet worth it.
 */
function errorDetail(err: unknown): { status?: number; body: string } {
  const { status, message } = (
    typeof err === "object" && err !== null ? err : {}
  ) as { status?: unknown; message?: unknown };
  return {
    ...(typeof status === "number" ? { status } : {}),
    body: typeof message === "string" && message ? message : String(err),
  };
}

/** A request that neither reads nor writes the browser's HTTP cache. */
function NoStore() {
  return (instance: Queryable): Queryable => {
    instance.on.pre(async function (url, init, result) {
      init.cache = "no-store";
      return [url, init, result];
    });
    return instance;
  };
}
