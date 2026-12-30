import { authenticator } from "otplib";
import { expect, it } from "vitest";
import { generateTotp } from "./totp.ts";

const SEED = "JBSWY3DPEHPK3PXP"; // the usual base32 example, not a real secret

it("gives six digits that the same seed accepts", () => {
  expect(generateTotp(SEED)).toMatch(/^\d{6}$/);
  expect(authenticator.check(generateTotp(SEED), SEED)).toBe(true);
});

it("ignores the spaces a setup screen puts in the seed", () => {
  const spaced = generateTotp("JBSW Y3DP EHPK 3PXP");
  expect(authenticator.check(spaced, SEED)).toBe(true);
});
