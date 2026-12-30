// @speel/core's provider conformance suite, run against SharePoint. What the suite must see without
// the provider under test (the people it writes, the rows it reads back) comes from plain REST.
import * as core from "@speel/core";
import {
  providerConformanceCases,
  type IProviderConformanceHarness,
} from "@speel/core/testing";
import { IdentityDbContext } from "@speel/identity";
import { FieldSpecBuilder, type SchemaOperation } from "@speel/migrations";
import {
  getSPFI,
  SharePointProvider,
  useSharePointSchema,
  type IUseSharePointOptions,
} from "@speel/pnpjs";

type SpfxContext = NonNullable<IUseSharePointOptions["spfxContext"]>;

export interface ConformanceLists {
  items: string;
  tags: string;
  documents: string;
}

export interface CaseResult {
  name: string;
  ok: boolean;
  error?: string;
}

const LABELS = ["Compliance", "Security", "Finance"];

class Tag extends core.SpeelEntity {
  @core.TextField({ required: true }) public Title: string | null = null;
}

class Item extends core.SpeelEntity {
  @core.TextField({ required: true }) public Title: string | null = null;
  @core.TextField() public Notes: string | null = null;
  @core.BooleanField() public Flag: boolean | null = null;
  @core.DateTimeField({ displayFormat: "DateTime" })
  public Due: Date | null = null;
  @core.MultiChoiceField({ options: LABELS })
  public Labels: string[] | null = null;
  @core.ManyToMany(() => Tag, { foreignKey: "TagsId" })
  public Tags: Tag[] | null = null;
  @core.ManyToOne(() => core.Principal, { foreignKey: "OwnerId" })
  public Owner: core.Principal | null = null;
  @core.ManyToMany(() => core.Principal, { foreignKey: "ReviewersId" })
  public Reviewers: core.Principal[] | null = null;
}

class Doc extends core.SpeelDocument {
  @core.TextField() public Title: string | null = null;
}

/** Makes the lists and columns above, through speel's own schema provider. */
export async function provision(
  context: SpfxContext,
  lists: ConformanceLists,
): Promise<void> {
  const schema = useSharePointSchema(context);
  const apply = async (operations: SchemaOperation[]) => {
    const results = await schema.applyAsync(
      operations,
      await schema.readSchemaAsync(),
    );
    const failed = results.filter(({ status }) => status === "failed");
    if (failed.length > 0) {
      throw new Error(
        `Provisioning failed: ${failed.map((f) => `${f.op.op}: ${f.error?.message}`).join("; ")}`,
      );
    }
  };
  const create = (
    title: string,
    template: core.ListTemplate,
  ): SchemaOperation => ({
    op: "createList",
    title,
    spec: { title, template },
  });
  await apply([
    create(lists.items, "genericList"),
    create(lists.tags, "genericList"),
    create(lists.documents, "documentLibrary"),
  ]);
  const column = (name: string) => new FieldSpecBuilder(name);
  await apply(
    [
      column("Notes").text(),
      column("Flag").boolean(),
      column("Due").dateTime({ displayFormat: "DateTime" }),
      column("Labels").multiChoice(LABELS),
      column("Tags").lookup({ list: lists.tags, multi: true }),
      column("Owner").user(),
      column("Reviewers").user({ multi: true }),
    ].map((field) => ({ op: "addField", list: lists.items, field })),
  );
}

interface RawPrincipal {
  Id: number;
  Title: string;
  LoginName: string;
  Email?: string;
}

/** Counts requests that look one of `ids` up in the User Information List, batched or not. */
async function countResolves(
  ids: readonly number[],
  run: () => Promise<void>,
): Promise<number> {
  const watched = new Set(ids);
  const send = globalThis.fetch;
  let count = 0;
  globalThis.fetch = (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    const body = typeof init?.body === "string" ? init.body : "";
    for (const line of `${url}\n${body}`.split(/\r?\n/)) {
      if (!/siteuserinfolist\/items/i.test(line)) continue;
      const byId = /siteuserinfolist\/items\((\d+)\)/i.exec(line);
      const asked = byId
        ? [byId[1]!]
        : [
            ...decodeURIComponent(line.replace(/\+/g, " ")).matchAll(
              /\bId eq (\d+)/g,
            ),
          ].map((match) => match[1]!);
      count += asked.filter((id) => watched.has(Number(id))).length;
    }
    return send(input, init);
  };
  try {
    await run();
  } finally {
    globalThis.fetch = send;
  }
  return count;
}

function harness(
  context: SpfxContext,
  lists: ConformanceLists,
): IProviderConformanceHarness {
  class ConformanceContext extends IdentityDbContext {
    protected override onModelCreating(builder: core.ModelBuilder): void {
      super.onModelCreating(builder);
      builder.entity(Item).toList(lists.items);
      builder.entity(Tag).toList(lists.tags);
      builder.entity(Doc).toList(lists.documents);
    }
  }
  const db = new ConformanceContext(
    new core.DbContextOptionsBuilder().useSharePoint(context).options,
  );
  const property = (type: core.EntityCtor, name: string): core.Property => {
    const found = db.model.findEntityType(type)?.findProperty(name);
    if (!found) throw new Error(`${type.name} has no property ${name}.`);
    return found;
  };
  const get = async <T>(path: string): Promise<T> => {
    const response = await fetch(
      `${context.pageContext.web.absoluteUrl}/_api/web/${path}`,
      {
        cache: "no-store",
        headers: { Accept: "application/json;odata=nometadata" },
      },
    );
    if (!response.ok) throw new Error(`GET ${path}: ${response.status}`);
    return (await response.json()) as T;
  };

  return {
    // Its own provider: the suite needs one that has not looked anybody up yet.
    provider: new SharePointProvider(getSPFI(db)),
    list: { kind: "title", value: lists.items },
    lookupTarget: { kind: "title", value: lists.tags },
    library: { kind: "title", value: lists.documents },
    libraryTitle: property(Doc, "Title"),
    folderPath: "speel/conformance",
    baseFields: [{ property: property(Item, "Title"), value: "conformance" }],
    multiChoiceValues: [LABELS[0]!, LABELS[1]!],
    properties: {
      text: property(Item, "Notes"),
      boolean: property(Item, "Flag"),
      dateTime: property(Item, "Due"),
      multiChoice: property(Item, "Labels"),
      multiLookup: property(Item, "TagsId"),
      person: property(Item, "OwnerId"),
      multiPerson: property(Item, "ReviewersId"),
    },
    async principals() {
      const { value: users } = await get<{ value: RawPrincipal[] }>(
        "siteusers?$filter=PrincipalType eq 1&$select=Id,Title,LoginName,Email&$top=500",
      );
      const [user, secondUser] = users.filter(
        ({ Email, LoginName }) =>
          !!Email && LoginName.startsWith("i:0#.f|membership|"),
      );
      if (!user || !secondUser) {
        throw new Error(
          "The conformance suite needs two people with an email who have visited the site.",
        );
      }
      const { value: groups } = await get<{ value: RawPrincipal[] }>(
        "sitegroups?$select=Id,Title,LoginName&$top=1",
      );
      return {
        user: { ...user, Email: user.Email! },
        secondUser: { ...secondUser, Email: secondUser.Email! },
        group: groups[0]!,
      };
    },
    async groupMembership() {
      const { value: groups } = await get<{
        value: { Id: number; Users: { Id: number }[] }[];
      }>("sitegroups?$select=Id,Users/Id&$expand=Users&$top=500");
      const found = groups.find(({ Users }) => Users.length > 0);
      const empty = groups.find(({ Users }) => Users.length === 0);
      if (!found) throw new Error("No group on the site has a member.");
      return {
        groupId: found.Id,
        userIds: found.Users.map(({ Id }) => Id),
        ...(empty && { emptyGroupId: empty.Id }),
      };
    },
    readBack: (list, id, columns) =>
      get(
        `lists/getByTitle('${list.value}')/items(${id})?$select=${columns.join(",")}`,
      ),
    countPrincipalResolves: countResolves,
  };
}

/** Runs every case, in the order the suite requires, and reports each. */
export async function runConformance(
  context: SpfxContext,
  lists: ConformanceLists,
): Promise<{ names: string[]; results: CaseResult[] }> {
  const cases = providerConformanceCases(harness(context, lists));
  const results: CaseResult[] = [];
  for (const { name, run } of cases) {
    try {
      await run();
      results.push({ name, ok: true });
    } catch (error) {
      const { name: kind, message } = error as Error;
      results.push({ name, ok: false, error: `${kind}: ${message}` });
    }
  }
  return { names: cases.map(({ name }) => name), results };
}
