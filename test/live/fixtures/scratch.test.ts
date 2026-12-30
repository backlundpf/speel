import { describe, expect, it } from "vitest";
import type { Rest } from "./rest.ts";
import { Scratch } from "./scratch.ts";

const title = (n: number) => `SpeelLive-170000000000${n}-x`;

/** A site with these lists and one group, whose deletions fail as told. */
function site(failures: Record<string, number>) {
  const lists = new Set(Object.keys(failures).concat("Documents"));
  const groups = new Map([[7, title(9)]]);
  const rest = {
    get: async (path: string) => ({
      value: path.startsWith("web/lists")
        ? [...lists].map((Title) => ({ Id: Title, Title }))
        : [...groups].map(([Id, Title]) => ({ Id, Title })),
    }),
    delete: async (path: string) => {
      const name = /'(.*)'/.exec(path)![1]!;
      if (failures[name]!-- > 0) throw new Error("423 locked");
      lists.delete(name);
    },
    post: async () => void groups.clear(),
  };
  return { scratch: new Scratch(rest as unknown as Rest), lists, groups };
}

describe("sweep", () => {
  it("tries again, and does not let one failure keep the rest", async () => {
    const { scratch, lists, groups } = site({ [title(1)]: 1, [title(2)]: 0 });
    await scratch.sweep();
    expect([...lists]).toEqual(["Documents"]);
    expect(groups.size).toBe(0);
  });

  it("names what will not go and why, after deleting the rest", async () => {
    const { scratch, lists } = site({ [title(1)]: 99, [title(2)]: 0 });
    await expect(scratch.sweep()).rejects.toThrow(
      new RegExp(`${title(1)}.*423 locked`, "s"),
    );
    expect([...lists]).toEqual([title(1), "Documents"]);
  });
});
