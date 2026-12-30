import { expect, it } from "vitest";
import { refusedArgument } from "./args.ts";

it.each([
  ["--trace", "on"],
  ["--trace=on"],
  ["--reporter=json"],
  ["checks/core", "--workers", "2"],
  ["-j", "2"],
  ["-j2"],
  ["--fully-parallel"],
])("refuses %s %s", (...args) => {
  expect(refusedArgument(args)).not.toBeNull();
});

it("allows choosing what to run", () => {
  const args = ["checks/core", "-g", "conformance", "--headed", "--list"];
  expect(refusedArgument(args)).toBeNull();
});
