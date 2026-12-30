import { describe, expect, it } from "vitest";
import { guardFetch } from "./guardFetch.ts";

const WEB = "https://contoso.sharepoint.com/_api/web/resetroleinheritance";
const READ = "https://contoso.sharepoint.com/_api/web";

function page() {
  const sent: string[] = [];
  const native = async (input: unknown) => {
    sent.push(String(input));
    return new Response("ok");
  };
  const target = { fetch: native as typeof fetch };
  guardFetch(target);
  return { target, sent };
}

describe("guardFetch", () => {
  it("refuses a forbidden write and sends the rest", async () => {
    const { target, sent } = page();
    await expect(target.fetch(WEB, { method: "POST" })).rejects.toThrow(
      "Refused",
    );
    await target.fetch(READ);
    expect(sent).toEqual([READ]);
  });

  it("still refuses after the page puts its own fetch in place", async () => {
    const { target, sent } = page();
    const own: string[] = [];
    target.fetch = async (input) => {
      own.push(String(input));
      return new Response("page");
    };
    await expect(target.fetch(WEB, { method: "POST" })).rejects.toThrow(
      "Refused",
    );
    expect(await (await target.fetch(READ)).text()).toBe("page");
    expect([own, sent]).toEqual([[READ], []]);
  });

  it("does not loop when the page wraps the fetch it found", async () => {
    const { target, sent } = page();
    const found = target.fetch;
    target.fetch = (input, init) => found(input, init);
    await target.fetch(READ);
    expect(sent).toEqual([READ]);
  });

  it("judges a Request object by its own method", async () => {
    const { target } = page();
    const request = new Request(WEB, { method: "POST" });
    await expect(target.fetch(request)).rejects.toThrow("Refused");
  });
});
