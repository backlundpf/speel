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
import type { BasePermissions } from "@speel/identity";
import type {
  IIdentityProvider,
  IdentityBatchOperation,
  IdentityBatchResult,
  PermissionKind,
  ResolvedResource,
  RoleDefinitionSpec,
  RoleDefinitionCloneSpec,
  RoleDefinitionChanges,
} from "@speel/identity";
import { KIND } from "./kindMap.js";
import { maskFor, withKinds } from "./permissionMask.js";
import { toRoleRecord } from "./roleKind.js";
import { searchDirectoryUsers, type GraphGet } from "./graphPeopleSearch.js";

type Rec = Record<string, unknown>;

/**
 * SharePoint caps an OData $batch at 100 sub-requests. PnPjs defaults
 * `maxRequests` to 20 and issues one sequential POST per chunk, so this must be
 * passed explicitly or a 100-op batch silently becomes 5 requests.
 */
const BATCH_REQUEST_LIMIT = 100;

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
    return await this.sp.web.getUserById(userId).groups();
  }

  async getRoleDefinitionsAsync(): Promise<Rec[]> {
    return ((await this.sp.web.roleDefinitions()) as Rec[]).map(toRoleRecord);
  }

  async createRoleDefinitionAsync(spec: RoleDefinitionSpec): Promise<Rec> {
    const added = await this.sp.web.roleDefinitions.add(
      spec.name,
      spec.description ?? "",
      spec.order ?? 0,
      maskFor(spec.permissions) as IBasePermissions,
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
    )()) as Rec & { BasePermissions: BasePermissions };
    const added = await this.sp.web.roleDefinitions.add(
      spec.name,
      spec.description ?? "",
      spec.order ?? 0,
      withKinds(source.BasePermissions, spec) as IBasePermissions,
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
        BasePermissions: BasePermissions;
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

  async getAssociatedGroupsAsync(): Promise<{
    owners?: Rec | null;
    members?: Rec | null;
    visitors?: Rec | null;
  }> {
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

    return {
      owners: web.AssociatedOwnerGroup ?? null,
      members: web.AssociatedMemberGroup ?? null,
      visitors: web.AssociatedVisitorGroup ?? null,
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
    return { ...created };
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
   * SharePoint's securables share one interface, so every permission method below is a line
   * on top of this. The security selector import above is what puts those methods there.
   * Takes the SPFI to build against, because a batched scope is a different instance.
   */
  /**
   * A securable for READING permission state: never from the HTTP cache. PnP sends GETs with
   * `cache: "no-cache"`, so the browser revalidates by ETag — and an item's or list's ETag
   * tracks its content version, which a permission change does not bump. SharePoint answers
   * 304 and the browser serves the state from before the change.
   */
  #fresh(resource: ResolvedResource) {
    return this.#securable(this.sp, resource).using(NoStore());
  }

  #securable(sp: SPFI, resource: ResolvedResource) {
    switch (resource.kind) {
      case "web":
        return sp.web;
      case "list":
        return sp.web.lists.getByTitle(resource.list);
      case "item":
        return sp.web.lists
          .getByTitle(resource.list)
          .items.getById(resource.id);
    }
  }

  async executeBatchAsync(
    ops: readonly IdentityBatchOperation[],
  ): Promise<readonly IdentityBatchResult[]> {
    if (ops.length === 0) return [];

    const [sp2, execute] = this.sp.batched({
      maxRequests: BATCH_REQUEST_LIMIT,
    });
    const ok = (clientToken: string): IdentityBatchResult => ({
      kind: "success",
      clientToken,
    });
    const opPromises: Promise<IdentityBatchResult>[] = ops.map((op) => {
      switch (op.kind) {
        case "addGroupMember":
          return sp2.web.siteGroups
            .getById(op.groupId)
            .users.add(op.loginName)
            .then(() => ok(op.clientToken))
            .catch((err: unknown) => this.#toFailure(op.clientToken, err));
        case "removeGroupMember":
          return sp2.web.siteGroups
            .getById(op.groupId)
            .users.removeById(op.userId)
            .then(() => ok(op.clientToken))
            .catch((err: unknown) => this.#toFailure(op.clientToken, err));
        case "breakInheritance":
          return this.#securable(sp2, op.resource)
            .breakRoleInheritance(op.copyExisting, op.clearSubscopes)
            .then(() => ok(op.clientToken))
            .catch((err: unknown) => this.#toFailure(op.clientToken, err));
        case "resetInheritance":
          return this.#securable(sp2, op.resource)
            .resetRoleInheritance()
            .then(() => ok(op.clientToken))
            .catch((err: unknown) => this.#toFailure(op.clientToken, err));
        case "grant":
          return this.#securable(sp2, op.resource)
            .roleAssignments.add(op.principalId, op.roleDefinitionId)
            .then(() => ok(op.clientToken))
            .catch((err: unknown) => this.#toFailure(op.clientToken, err));
        case "revoke":
          return this.#securable(sp2, op.resource)
            .roleAssignments.remove(op.principalId, op.roleDefinitionId)
            .then(() => ok(op.clientToken))
            .catch((err: unknown) => this.#toFailure(op.clientToken, err));
      }
    });

    await execute();
    return Promise.all(opPromises);
  }

  /**
   * PnP throws HttpRequestError-ish objects; keep the status and the most readable message.
   * Duplicated from SharePointProvider rather than shared — small enough that a new export
   * across the seam is not yet worth it.
   */
  #toFailure(clientToken: string, err: unknown): IdentityBatchResult {
    let status: number | undefined;
    let body = err instanceof Error ? err.message : String(err);
    if (typeof err === "object" && err !== null) {
      const e = err as { status?: number; message?: string };
      if (typeof e.status === "number") status = e.status;
      if (e.message) body = e.message;
    }
    return status !== undefined
      ? { kind: "failure", clientToken, status, body }
      : { kind: "failure", clientToken, body };
  }

  async getEffectivePermissionsAsync(
    resource: ResolvedResource,
    loginName?: string,
  ): Promise<BasePermissions> {
    const securable = this.#fresh(resource);
    const mask =
      loginName === undefined
        ? await securable.getCurrentUserEffectivePermissions()
        : await securable.getUserEffectivePermissions(loginName);
    return mask;
  }

  hasPermission(mask: BasePermissions, kind: PermissionKind): boolean {
    // PnP's own arithmetic. `hasPermissions` takes the mask explicitly and declares no `this`,
    // so which securable it hangs off is irrelevant — sp.web is simply the one always present.
    return this.sp.web.hasPermissions(mask as IBasePermissions, KIND[kind]);
  }

  async getRoleAssignmentsAsync(resource: ResolvedResource): Promise<Rec[]> {
    const assignments: Rec[] = await this.#fresh(
      resource,
    ).roleAssignments.expand("Member", "RoleDefinitionBindings")();
    return assignments.map(withRoleRecords);
  }

  /**
   * The unique flag and every assignment with its member and role bindings, in one request —
   * the same select/expand paths the entity securable expand uses, so the record has the
   * shape identity's materializer already reads.
   */
  async getSecurableAsync(resource: ResolvedResource): Promise<Rec> {
    const rec: unknown = await this.#fresh(resource)
      .select(
        "HasUniqueRoleAssignments",
        "RoleAssignments/Member",
        "RoleAssignments/RoleDefinitionBindings",
      )
      .expand(
        "RoleAssignments/Member",
        "RoleAssignments/RoleDefinitionBindings",
      )();
    const securable = { ...(rec as Rec) };
    if (Array.isArray(securable.RoleAssignments)) {
      securable.RoleAssignments = (securable.RoleAssignments as Rec[]).map(
        withRoleRecords,
      );
    }
    return securable;
  }
}

/** A wire assignment with the roles bound in it mapped like any other role record. */
function withRoleRecords(assignment: Rec): Rec {
  const bindings = assignment.RoleDefinitionBindings;
  return Array.isArray(bindings)
    ? {
        ...assignment,
        RoleDefinitionBindings: (bindings as Rec[]).map(toRoleRecord),
      }
    : assignment;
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
