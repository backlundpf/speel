/**
 * Runs one step of signing in. A failed `fill` prints the text it typed, which here is a
 * password or a code, so the original error is dropped rather than kept as the cause.
 */
export async function signInStep<T>(
  name: string,
  run: () => Promise<T>,
): Promise<T> {
  try {
    return await run();
  } catch {
    throw new Error(`Sign-in failed at: ${name}`);
  }
}
