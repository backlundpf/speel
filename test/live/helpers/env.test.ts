import { describe, expect, it } from "vitest";
import { loadConfig } from "./env.ts";

const ALL = {
  SP_BASE_URL: "https://contoso.sharepoint.com/sites/x/",
  SP_TEST_USER: "tester@contoso.com",
  SP_TEST_PASSWORD: "pw",
  SP_TEST_TOTP_SEED: "JBSWY3DPEHPK3PXP",
};

describe("loadConfig", () => {
  it("reads the site, without a trailing slash, and the account", () => {
    expect(loadConfig(ALL)).toEqual({
      siteUrl: "https://contoso.sharepoint.com/sites/x",
      user: {
        username: "tester@contoso.com",
        password: "pw",
        totpSeed: "JBSWY3DPEHPK3PXP",
      },
    });
  });

  it("names every missing or blank variable in one error, and no value", () => {
    const missing = () =>
      loadConfig({ SP_TEST_USER: "tester@contoso.com", SP_TEST_PASSWORD: " " });
    expect(missing).toThrow(
      "Missing: SP_BASE_URL, SP_TEST_PASSWORD, SP_TEST_TOTP_SEED",
    );
    expect(missing).not.toThrow(/tester/);
  });

  it("refuses a site that is not an https URL", () => {
    expect(() => loadConfig({ ...ALL, SP_BASE_URL: "contoso" })).toThrow(
      "SP_BASE_URL must be an https URL",
    );
  });
});
