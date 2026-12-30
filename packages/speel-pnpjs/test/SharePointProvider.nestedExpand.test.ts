// test/SharePointProvider.nestedExpand.test.ts
//
// The role-assignments expand: the clause names a provider source, and the provider owns
// both the nested $select/$expand it takes and the shape every read path answers in.
import { describe, it, expect } from "vitest";
import { SharePointProvider } from "../src/SharePointProvider.js";
import { SharePointIdentityProvider } from "../src/identity/SharePointIdentityProvider.js";
import {
  initSpeelDbContext,
  InvalidOperationException,
  SpeelEntity,
  type IExpandClause,
  type IListHandle,
  type ModelBuilder,
} from "@speel/core";
import {
  diffSecurable,
  IdentityDbContext,
  initSpeelIdentity,
  planOperations,
} from "@speel/identity";

const PROJECTS: IListHandle = { kind: "title", value: "Projects" };
const FIELDS = ["Id", "Title"];

const clause: IExpandClause = {
  navColumn: "RoleAssignments",
  selectFields: [],
  source: { kind: "provider", key: "roleAssignments" },
};

/** The row as SharePoint sends it: the flag beside the assignments, not under them. */
const rawRow = () => ({
  Id: 1,
  Title: "P",
  HasUniqueRoleAssignments: true,
  RoleAssignments: [
    {
      PrincipalId: 3,
      Member: { Id: 3, Title: "Auditors", PrincipalType: 8 },
      RoleDefinitionBindings: [
        { Id: 1, Name: "Read" },
        { Id: 2, Name: "Limited Access" },
      ],
    },
  ],
});

const shaped = {
  Id: 1,
  Title: "P",
  RoleAssignments: {
    HasUniqueRoleAssignments: true,
    RoleAssignments: [
      {
        member: expect.objectContaining({
          Id: 3,
          Title: "Auditors",
          PrincipalType: 8,
        }),
        roles: ["Read", "Limited Access"],
      },
    ],
  },
};

const CHANGES_XML = `<listitems><Changes LastChangeToken="1;3;g;638400000000000000;9"></Changes></listitems>`;

/** Serves `row` on every read path and records each request's $select and $expand. */
function fakeSp(row: () => Record<string, unknown> = rawRow) {
  const requests: { selects: string[]; expands: string[] }[] = [];
  const queryable = (answer: () => unknown) => {
    const request = { selects: [] as string[], expands: [] as string[] };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const q: any = async () => {
      requests.push(request);
      return answer();
    };
    q.select = (...s: string[]) => {
      request.selects.push(...s);
      return q;
    };
    q.expand = (...e: string[]) => {
      request.expands.push(...e);
      return q;
    };
    q.filter = q.top = q.using = () => q;
    q[Symbol.asyncIterator] = async function* () {
      requests.push(request);
      yield [row()];
    };
    return q;
  };
  const list = {
    get items() {
      return Object.assign(
        queryable(() => ({ value: [row()] })),
        { getById: () => queryable(row) },
      );
    },
    getListItemChangesSinceToken: async () => CHANGES_XML,
  };
  const sp = {
    web: { lists: { getByTitle: () => list, getById: () => list } },
    batched: () => [sp, async () => undefined],
  };
  return { sp, provider: new SharePointProvider(sp as never), requests };
}

type Read = (
  p: SharePointProvider,
  expand: readonly IExpandClause[],
) => Promise<unknown>;

const reads: [string, Read][] = [
  [
    "getItemByIdAsync",
    (p, expand) => p.getItemByIdAsync(PROJECTS, 1, FIELDS, { expand }),
  ],
  [
    "getItemsByIdsAsync",
    async (p, expand) =>
      (await p.getItemsByIdsAsync(PROJECTS, [1], FIELDS, { expand }))[0],
  ],
  [
    "getItemsPagedAsync",
    async (p, expand) =>
      (await p.getItemsPagedAsync(PROJECTS, FIELDS, 50, undefined, { expand }))
        .items[0],
  ],
  [
    "executeReadBatchAsync, items",
    async (p, expand) =>
      (
        await p.executeReadBatchAsync([
          {
            kind: "items",
            source: PROJECTS,
            fields: FIELDS,
            pageSize: 50,
            options: { expand },
            clientToken: "a",
          },
        ])
      )[0]!.items[0],
  ],
  [
    "executeReadBatchAsync, itemsByIds",
    async (p, expand) =>
      (
        await p.executeReadBatchAsync([
          {
            kind: "itemsByIds",
            source: PROJECTS,
            ids: [1],
            fields: FIELDS,
            expand,
            clientToken: "a",
          },
        ])
      )[0]!.items[0],
  ],
  [
    "the change feed",
    async (p, expand) =>
      (await p.getListItemChangesSinceToken(PROJECTS, "", FIELDS, expand))
        .changed[0],
  ],
];

describe("SharePointProvider role-assignments expand", () => {
  it.each(reads)(
    "%s asks once for the nested paths and answers in the neutral shape",
    async (_name, read) => {
      const { provider, requests } = fakeSp();
      const record = await read(provider, [clause]);

      expect(requests).toEqual([
        {
          selects: [
            "Id",
            "Title",
            "RoleAssignments/Member",
            "RoleAssignments/RoleDefinitionBindings",
            "HasUniqueRoleAssignments",
          ],
          expands: [
            "RoleAssignments",
            "RoleAssignments/Member",
            "RoleAssignments/RoleDefinitionBindings",
          ],
        },
      ]);
      expect(record).toEqual(shaped);
      expect(record).not.toHaveProperty("HasUniqueRoleAssignments");
    },
  );

  it("converts a person column and role assignments asked for together, each its own way", async () => {
    const { provider, requests } = fakeSp(() => ({
      ...rawRow(),
      Owner: { Id: 7, Title: "Ada", EMail: "ada@contoso.com" },
    }));
    const { items } = await provider.getItemsPagedAsync(
      PROJECTS,
      FIELDS,
      50,
      undefined,
      {
        expand: [
          {
            navColumn: "Owner",
            selectFields: ["Title", "Email"],
            source: { kind: "provider", key: "principals" },
          },
          clause,
        ],
      },
    );

    expect(requests).toEqual([
      {
        selects: [
          "Id",
          "Title",
          "Owner/Title",
          "Owner/EMail",
          "RoleAssignments/Member",
          "RoleAssignments/RoleDefinitionBindings",
          "HasUniqueRoleAssignments",
        ],
        expands: [
          "Owner",
          "RoleAssignments",
          "RoleAssignments/Member",
          "RoleAssignments/RoleDefinitionBindings",
        ],
      },
    ]);
    expect(items).toEqual([
      {
        ...shaped,
        Owner: { Id: 7, Title: "Ada", Email: "ada@contoso.com" },
      },
    ]);
  });

  it("refuses an expand sourced from a key it does not serve", async () => {
    const { provider, requests } = fakeSp();
    await expect(
      provider.getItemsPagedAsync(PROJECTS, FIELDS, 50, undefined, {
        expand: [{ ...clause, source: { kind: "provider", key: "nope" } }],
      }),
    ).rejects.toThrow(/nope/);
    expect(requests).toEqual([]);
  });
});

class Project extends SpeelEntity {
  Title?: string;
}
class Ctx extends IdentityDbContext {
  projects = this.set(Project);
  protected override onModelCreating(mb: ModelBuilder): void {
    super.onModelCreating(mb);
    mb.entity(Project, (b) => {
      b.toList("Projects");
      b.property((e) => e.Title).isText();
    });
  }
}

describe("@speel/identity's expand through SharePointProvider", () => {
  it("loads a row and its permissions in one request, as permissions.for(row).securable() reads them", async () => {
    const { sp, provider, requests } = fakeSp();
    const ctx = initSpeelDbContext(Ctx, (b) => b.useProvider(provider));
    const identity = initSpeelIdentity(ctx, (b) =>
      b.useProvider(new SharePointIdentityProvider(sp as never)),
    );

    const row = await ctx.projects
      .expand((x) => x.RoleAssignments)
      .firstOrDefaultAsync();

    expect(requests).toHaveLength(1);
    expect(row!.RoleAssignments![0]!.roles).toEqual(["Read", "Limited Access"]);
    const { RoleAssignments, HasUniqueRoleAssignments } = row!;
    expect({ RoleAssignments, HasUniqueRoleAssignments }).toStrictEqual(
      await identity.permissions.for(row!).securable(),
    );
  });

  it.each([
    [
      "a holder's roles",
      () => ({
        ...rawRow(),
        RoleAssignments: [{ PrincipalId: 3, Member: { Id: 3 } }],
      }),
    ],
    [
      "the unique flag",
      () => {
        const { HasUniqueRoleAssignments: _, ...row } = rawRow();
        return row;
      },
    ],
  ])(
    "refuses to compare a row SharePoint answered without %s",
    async (_name, answer) => {
      const { sp, provider } = fakeSp(answer);
      const ctx = initSpeelDbContext(Ctx, (b) => b.useProvider(provider));
      const identity = initSpeelIdentity(ctx, (b) =>
        b.useProvider(new SharePointIdentityProvider(sp as never)),
      );
      const row = await ctx.projects
        .expand((x) => x.RoleAssignments)
        .firstOrDefaultAsync();
      const read = await identity.permissions.for(row!).securable();

      const options = { ignoreRoles: [] };
      for (const actual of [row!, read]) {
        for (const inherits of [true, false]) {
          const desired = { inherits, assignments: [] };
          expect(() => diffSecurable(actual, desired, options)).toThrow(
            InvalidOperationException,
          );
          expect(() => planOperations(actual, desired, options)).toThrow(
            InvalidOperationException,
          );
        }
      }
    },
  );
});
