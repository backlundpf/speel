/** Playwright options that would record the password, or have two workers delete each other's lists. */
const REFUSED =
  /^(?:--(?:trace|reporter|workers|fully-parallel|ui|config)(?:$|[=-])|-[jc])/;

/** The first argument the runner must not pass on, or null. */
export function refusedArgument(args: readonly string[]): string | null {
  return args.find((arg) => REFUSED.test(arg)) ?? null;
}
