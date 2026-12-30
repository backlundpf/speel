import { expect, test } from "../../fixtures/live.ts";
import { whoIs } from "../../fixtures/permissions.ts";

test("associated() gives the web's three groups", async ({ live, rest }) => {
  const raw = await Promise.all(
    ["owner", "member", "visitor"].map((kind) =>
      rest.get<{ Id: number }>(`web/associated${kind}group?$select=Id`),
    ),
  );
  const { value: owned } = await rest.get<{
    value: { Id: number; Owner: { Id: number } }[];
  }>("web/sitegroups?$select=Id,Owner/Id&$expand=Owner&$top=5000");

  const groups = await live.evaluate(async () => {
    const { identity } = speelLive.connect("unused");
    const { owners, members, visitors } = await identity.groups.associated();
    return [owners, members, visitors].map(
      (g) => g && { Id: g.Id, OwnerId: g.OwnerId, type: g.PrincipalType },
    );
  });

  expect(groups).toEqual(
    raw.map(({ Id }) => ({
      Id,
      OwnerId: owned.find((group) => group.Id === Id)!.Owner.Id,
      type: 8,
    })),
  );
});

// SharePoint's own REST call for this answers 200 to a group as owner and changes nothing.
test("a group can be created with another group as its owner, then given to a user", async ({
  live,
  rest,
  scratch,
}) => {
  const title = scratch.title("owned");
  const { owners, me } = await whoIs(rest);
  const made = await live.evaluate(
    async ({ title, owners }) => {
      const { identity } = speelLive.connect("unused");
      const group = await identity.groups.create(title, { owner: owners });
      return { id: group.Id!, ownerId: group.OwnerId };
    },
    { title, owners },
  );
  const owner = async () =>
    (
      await rest.get<{ Id: number }>(
        `web/sitegroups/getById(${made.id})/owner?$select=Id`,
      )
    ).Id;
  expect(made.ownerId).toBe(owners);
  expect(await owner()).toBe(owners);

  await live.evaluate(
    ({ id, me }) =>
      speelLive.connect("unused").identity.groups.setOwner(id, me),
    { id: made.id, me },
  );
  expect(await owner()).toBe(me);
});

test("a new group gains and loses a member", async ({
  live,
  rest,
  scratch,
}) => {
  const title = scratch.title("made-by-speel");
  const { me } = await whoIs(rest);
  const seen = await live.evaluate(async (title) => {
    const { identity } = speelLive.connect("unused");
    const group = await identity.groups.create(title, {
      description: "made by the live check",
    });
    const before = await identity.groups.isMember(group);
    identity.groups.addMember(group);
    await identity.saveChangesAsync();
    return {
      id: group.Id!,
      type: group.PrincipalType,
      before,
      after: await identity.groups.isMember(group),
      inMine: (await identity.groups.groupsFor()).some(
        (g) => g.Title === title,
      ),
    };
  }, title);
  expect(seen).toMatchObject({ type: 8, after: true, inMine: true });

  const members = () =>
    rest
      .get<{ value: { Id: number }[] }>(
        `web/sitegroups/getById(${seen.id})/users?$select=Id`,
      )
      .then(({ value }) => value.map(({ Id }) => Id));
  expect(await members()).toEqual([me]);

  await live.evaluate(async (id) => {
    const { identity } = speelLive.connect("unused");
    identity.groups.removeMember(id);
    await identity.saveChangesAsync();
  }, seen.id);
  expect(await members()).toEqual([]);
});
