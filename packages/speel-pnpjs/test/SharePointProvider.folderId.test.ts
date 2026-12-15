// test/SharePointProvider.folderId.test.ts
import { describe, it, expect } from "vitest";
import { SharePointProvider } from "../src/SharePointProvider.js";

const list = { kind: "title" as const, value: "Docs" };

/** Fake spfi answering a folder's listItemAllFields read. */
function fakeSp(answer: () => Promise<unknown>) {
  const calls: { folderRequests: string[]; selects: string[][] } = {
    folderRequests: [],
    selects: [],
  };
  const makeList = () => ({
    rootFolder: {
      select: (_f: string) => async () => ({
        ServerRelativeUrl: "/sites/dev/Docs",
      }),
    },
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sp2: any = {
    web: {
      lists: { getByTitle: makeList, getById: makeList },
      getFolderByServerRelativePath: (src: string) => {
        calls.folderRequests.push(src);
        return {
          listItemAllFields: {
            select: (...f: string[]) => {
              calls.selects.push(f);
              return answer;
            },
          },
        };
      },
    },
    batched() {
      return [sp2, async () => undefined];
    },
  };
  return { sp2, calls };
}

describe("SharePointProvider.getFolderIdAsync", () => {
  it("reads the folder's list item Id under the list root", async () => {
    const { sp2, calls } = fakeSp(async () => ({ Id: 42 }));
    const provider = new SharePointProvider(sp2 as never);
    expect(await provider.getFolderIdAsync(list, "customer-7")).toBe(42);
    expect(calls.folderRequests).toEqual(["/sites/dev/Docs/customer-7"]);
    expect(calls.selects).toEqual([["Id"]]);
  });

  it("returns null for a missing folder (404)", async () => {
    const { sp2 } = fakeSp(() =>
      Promise.reject({ status: 404, message: "File Not Found." }),
    );
    const provider = new SharePointProvider(sp2 as never);
    expect(await provider.getFolderIdAsync(list, "nope")).toBeNull();
  });

  it("returns null when the folder has no list item", async () => {
    const { sp2 } = fakeSp(async () => ({}));
    const provider = new SharePointProvider(sp2 as never);
    expect(await provider.getFolderIdAsync(list, "nope")).toBeNull();
  });

  it("propagates other failures", async () => {
    const { sp2 } = fakeSp(() =>
      Promise.reject({ status: 403, message: "Access denied." }),
    );
    const provider = new SharePointProvider(sp2 as never);
    await expect(provider.getFolderIdAsync(list, "a")).rejects.toMatchObject({
      message: "Access denied.",
    });
  });
});
