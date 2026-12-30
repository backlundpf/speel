/**
 * Runs a request made with Playwright's API client. When one fails, Playwright appends every
 * header it sent to the error, the session's cookies among them, so only the first line is kept.
 */
export async function withoutCallLog<T>(
  what: string,
  run: () => Promise<T>,
): Promise<T> {
  try {
    return await run();
  } catch (error) {
    throw new Error(`${what}: ${(error as Error).message.split("\n")[0]}`);
  }
}
