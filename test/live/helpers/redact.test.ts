import { describe, expect, it } from "vitest";
import { redact, redactLines, secretsOf } from "./redact.ts";

const secrets = secretsOf({
  siteUrl: "https://contoso.sharepoint.com/sites/speel-test",
  user: {
    username: "Ann.Tester@contoso.onmicrosoft.com",
    password: "p&ss w0rd",
    totpSeed: "JBSW Y3DP",
  },
});

describe("redact", () => {
  it("removes the host, the site path and the account", () => {
    const line = redact(
      "GET https://contoso.sharepoint.com/sites/speel-test/_api/web as ann.tester@contoso.onmicrosoft.com",
      secrets,
    );
    expect(line).toBe("GET https://<host><site>/_api/web as <user>");
  });

  it("removes the password and the seed, plain and URL-encoded", () => {
    expect(redact('fill("p&ss w0rd")', secrets)).toBe('fill("<password>")');
    expect(redact("passwd=p%26ss%20w0rd", secrets)).toBe("passwd=<password>");
    expect(redact("JBSW Y3DP / JBSWY3DP", secrets)).toBe("<seed> / <seed>");
  });

  it("removes the tenant from its other hosts and from encoded names", () => {
    const out = redact(
      "https://contoso-my.sharepoint.com/personal/ann_tester_contoso_onmicrosoft_com",
      secrets,
    );
    expect(out).not.toMatch(/contoso|ann/i);
  });

  it("removes anybody else's email address", () => {
    expect(redact("Email 'bo.b+x@fabrikam.co.uk'", secrets)).toBe(
      "Email '<email>'",
    );
    expect(redact("user=bo%40fabrikam.com&x=1", secrets)).toBe(
      "user=<email>&x=1",
    );
  });

  it("removes session cookies and digests from a logged request", () => {
    const log =
      "Call log:\n  - → GET https://x\n    -   cookie: FedAuth=abc; rtFa=def\n  X-RequestDigest: 0x12,30 Dec\n  set-cookie: a=b\n  accept: */*";
    expect(redact(log, secrets)).toBe(
      "Call log:\n  - → GET https://x\n    -   cookie: <removed>\n  X-RequestDigest: <removed>\n  set-cookie: <removed>\n  accept: */*",
    );
  });

  it("leaves other text alone", () => {
    expect(redact("Limited Access is kind 1", secrets)).toBe(
      "Limited Access is kind 1",
    );
  });

  it("does not treat the root site's path as a secret", () => {
    const root = secretsOf({
      siteUrl: "https://contoso.sharepoint.com",
      user: { username: "a@contoso.com", password: "pw12", totpSeed: "ABCD" },
    });
    expect(redact("a/b", root)).toBe("a/b");
  });
});

describe("redactLines", () => {
  it("catches a secret split across chunks, and a last line without a newline", async () => {
    const stream = redactLines(secrets);
    const out: string[] = [];
    stream.on("data", (chunk: Buffer) => out.push(chunk.toString()));
    const ended = new Promise((resolve) => stream.on("end", resolve));
    stream.write("typed p&ss");
    stream.write(" w0rd\nthen Ann.Tester@con");
    stream.end("toso.onmicrosoft.com");
    await ended;
    expect(out.join("")).toBe("typed <password>\nthen <user>");
  });

  it("catches a secret with a colour code in the middle, and drops the code", async () => {
    const stream = redactLines(secrets);
    const out: string[] = [];
    stream.on("data", (chunk: Buffer) => out.push(chunk.toString()));
    const ended = new Promise((resolve) => stream.on("end", resolve));
    stream.end("\u001b[31mp&ss \u001b[7mw0\u001b[27mrd\u001b[39m\n");
    await ended;
    expect(out.join("")).toBe("<password>\n");
  });
});
