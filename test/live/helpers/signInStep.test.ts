import { expect, it } from "vitest";
import { signInStep } from "./signInStep.ts";

it("names the step, and drops the text a failed fill prints", async () => {
  const fails = () =>
    Promise.reject(new Error('locator.fill: Timeout\n  - fill("hunter2")'));
  const error: Error = await signInStep("enter the password", fails).then(
    () => expect.unreachable(),
    (e: Error) => e,
  );
  expect(error.message).toBe("Sign-in failed at: enter the password");
  expect(`${error.stack} ${JSON.stringify(error.cause)}`).not.toContain(
    "hunter2",
  );
});

it("returns what the step returns", async () => {
  expect(await signInStep("ask", async () => 7)).toBe(7);
});
