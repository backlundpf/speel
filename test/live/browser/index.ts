// What the checks run inside the SharePoint page. The packages are imported by name, so this is
// the built `dist` an app gets, wired as an SPFx web part wires it: PnPjs sends every request with
// its own retries, form digest and caching.
import * as core from "@speel/core";
import * as identityModule from "@speel/identity";
import * as pnpjs from "@speel/pnpjs";
import {
  provision,
  runConformance,
  type ConformanceLists,
} from "./conformance.ts";
import { forbiddenWrite } from "../helpers/guard.ts";

/** What stock SharePoint pages publish, and all that PnPjs's `SPFx` behavior reads. */
interface PageContextInfo {
  webAbsoluteUrl: string;
  formDigestValue: string;
  formDigestTimeoutSeconds: number;
}

const info = (globalThis as unknown as { _spPageContextInfo: PageContextInfo })
  ._spPageContextInfo;

/** The part of an SPFx `this.context` that speel and PnPjs use. */
const context = {
  pageContext: {
    web: { absoluteUrl: info.webAbsoluteUrl },
    legacyPageContext: info,
  },
};

/** The entity every scratch list holds. */
export class Row extends core.SpeelEntity {
  @core.TextField({ required: true }) public Title: string | null = null;
}

/** A context over one scratch list, bound by title or by id, and the identity that goes with it. */
function connect(list: string | { id: string }) {
  class LiveContext extends identityModule.IdentityDbContext {
    public rows = this.set(Row);
    protected override onModelCreating(builder: core.ModelBuilder): void {
      super.onModelCreating(builder);
      builder.entity(Row).toList(list);
    }
  }
  const db = new LiveContext(
    new core.DbContextOptionsBuilder().useSharePoint(context).options,
  );
  const identity = identityModule.initSpeelIdentity(db, (b) => {
    b.useProvider(pnpjs.useSharePointIdentity(context));
  });
  return { db, rows: db.rows, identity };
}

export type Outcome<T> =
  | { ok: true; value: T }
  | {
      ok: false;
      name: string;
      message: string;
      /** From an `IdentitySaveException`. */
      applied?: number;
      failures?: { op: string; outcome: string; message: string }[];
    };

/** A promise's result as plain data, because an exception loses its fields leaving the page. */
async function outcome<T>(work: Promise<T>): Promise<Outcome<T>> {
  try {
    return { ok: true, value: await work };
  } catch (error) {
    const { name, message } = error as Error;
    if (!(error instanceof identityModule.IdentitySaveException)) {
      return { ok: false, name, message };
    }
    return {
      ok: false,
      name,
      message,
      applied: error.applied,
      failures: error.failures.map((f) => ({
        op: f.operation.op,
        outcome: f.outcome,
        message: f.error.message,
      })),
    };
  }
}

/** Who holds which roles, by principal id. The same shape the checks read over REST. */
export interface Held {
  unique: boolean;
  roles: Record<number, string[]>;
}

function held(securable: identityModule.ISecurable): Held {
  const { HasUniqueRoleAssignments: unique, RoleAssignments: assignments } =
    securable;
  if (unique === undefined || assignments === undefined) {
    throw new Error("This securable was not fully read.");
  }
  return { unique, roles: rolesOf(assignments) };
}

function rolesOf(
  assignments: readonly identityModule.RoleAssignment[],
): Held["roles"] {
  return Object.fromEntries(
    assignments.map(({ member, roles }) => [member.Id, [...roles].sort()]),
  );
}

const live = {
  core,
  identity: identityModule,
  pnpjs,
  context,
  Row,
  connect,
  outcome,
  held,
  rolesOf,
  provisionConformance: (lists: ConformanceLists) => provision(context, lists),
  runConformance: (lists: ConformanceLists) => runConformance(context, lists),
};
export type Live = typeof live;

declare global {
  // The specs name this inside `page.evaluate`.
  var speelLive: Live;
}

const send = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : String(input);
  const method =
    init?.method ?? (input instanceof Request ? input.method : "GET");
  const body = typeof init?.body === "string" ? init.body : undefined;
  const reason = forbiddenWrite(url, method, body);
  if (reason !== null) throw new Error(reason);
  return send(input, init);
};

globalThis.speelLive = live;
