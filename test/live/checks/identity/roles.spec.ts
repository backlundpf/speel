import { expect, test } from "../../fixtures/live.ts";
import { finding } from "../../helpers/finding.ts";

interface RawRole {
  Name: string;
  RoleTypeKind: number;
  Hidden: boolean;
}

test("Limited Access is kind 1, and getByKind finds it", async ({
  live,
  rest,
}) => {
  const { value: roles } = await rest.get<{ value: RawRole[] }>(
    "web/roledefinitions?$select=Name,RoleTypeKind,Hidden",
  );
  const facts = ({ Name, RoleTypeKind, Hidden }: RawRole) => ({
    Name,
    RoleTypeKind,
    Hidden,
  });
  // By number, so that a role somebody made on the test site is never named in the output.
  finding(
    "built-in roles",
    roles.filter(({ RoleTypeKind }) => RoleTypeKind !== 0).map(facts),
  );

  const { system, guest } = await live.evaluate(async () => {
    const { identity } = speelLive.connect("unused");
    return {
      system: [...speelLive.pnpjs.SYSTEM_ROLES],
      guest: (await identity.roles.getByKind("guest"))?.Name ?? null,
    };
  });
  const present = roles.filter(({ Name }) => system.includes(Name));
  finding("roles SYSTEM_ROLES names", present.map(facts));
  finding("SYSTEM_ROLES missing on this site", {
    names: system.filter((name) => !roles.some(({ Name }) => Name === name)),
  });
  finding("Hidden picks out exactly the system roles", {
    exact:
      JSON.stringify(
        roles
          .filter((r) => r.Hidden)
          .map((r) => r.Name)
          .sort(),
      ) === JSON.stringify(present.map((r) => r.Name).sort()),
  });

  expect(
    roles.find(({ Name }) => Name === "Limited Access")?.RoleTypeKind,
  ).toBe(1);
  expect(guest).toBe("Limited Access");
});
