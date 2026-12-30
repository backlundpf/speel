import { authenticator } from "otplib";

/** The current one-time code. Its defaults are Microsoft's: SHA-1, six digits, 30 seconds. */
export function generateTotp(seed: string): string {
  return authenticator.generate(seed.replace(/\s+/g, ""));
}
