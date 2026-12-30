import type { APIRequestContext, APIResponse } from "@playwright/test";
import { withoutCallLog } from "../helpers/callLog.ts";
import { forbiddenWrite } from "../helpers/guard.ts";

const MAX_WAITS = 5;

/**
 * SharePoint's REST API, called from Node. It shares nothing with the code under test: no PnPjs,
 * no speel, and no browser cache.
 */
export class Rest {
  #digest: { value: string; expires: number } | undefined;

  constructor(
    private readonly request: APIRequestContext,
    private readonly siteUrl: string,
  ) {}

  /** Reads `path`, relative to `_api/`. */
  async get<T>(path: string): Promise<T> {
    const response = await this.#send("GET", path);
    return (await this.#checked("GET", path, response)).json() as Promise<T>;
  }

  /** The bare status, for asking whether something exists. */
  async status(path: string): Promise<number> {
    return (await this.#send("GET", path)).status();
  }

  async post<T>(path: string, body?: object): Promise<T | undefined> {
    const response = await this.#send("POST", path, body);
    const text = await (await this.#checked("POST", path, response)).text();
    return text === "" ? undefined : (JSON.parse(text) as T);
  }

  /** Deletes for good, past the recycle bin. What is already gone counts as deleted. */
  async delete(path: string): Promise<void> {
    const response = await this.#send("DELETE", path);
    if (response.status() !== 404)
      await this.#checked("DELETE", path, response);
  }

  async #checked(
    method: string,
    path: string,
    response: APIResponse,
  ): Promise<APIResponse> {
    if (response.ok()) return response;
    throw new Error(
      `${method} ${path} answered ${response.status()}: ${await response.text()}`,
    );
  }

  async #send(
    method: "GET" | "POST" | "DELETE",
    path: string,
    body?: object,
  ): Promise<APIResponse> {
    const url = `${this.siteUrl}/_api/${path}`;
    const reason = forbiddenWrite(url, method);
    if (reason !== null) throw new Error(reason);
    const headers: Record<string, string> = {
      Accept: "application/json;odata=nometadata",
      ...(method !== "GET" && { "X-RequestDigest": await this.#getDigest() }),
      ...(method === "DELETE" && { "IF-MATCH": "*" }),
      ...(body && { "Content-Type": "application/json;odata=nometadata" }),
    };
    return this.#waitingOutThrottling(`${method} ${path}`, () =>
      this.request.fetch(url, { method, headers, ...(body && { data: body }) }),
    );
  }

  /** Teardown must not leave lists behind because SharePoint was busy. */
  async #waitingOutThrottling(
    what: string,
    send: () => Promise<APIResponse>,
  ): Promise<APIResponse> {
    for (let waits = 0; ; waits++) {
      const response = await withoutCallLog(what, send);
      if (![429, 503].includes(response.status()) || waits === MAX_WAITS) {
        return response;
      }
      const seconds = Number(response.headers()["retry-after"]) || 2 ** waits;
      await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
    }
  }

  async #getDigest(): Promise<string> {
    if (this.#digest === undefined || this.#digest.expires < Date.now()) {
      const response = await this.#waitingOutThrottling("contextinfo", () =>
        this.request.post(`${this.siteUrl}/_api/contextinfo`, {
          headers: { Accept: "application/json;odata=nometadata" },
        }),
      );
      const info = (await (
        await this.#checked("POST", "contextinfo", response)
      ).json()) as {
        FormDigestValue: string;
        FormDigestTimeoutSeconds: number;
      };
      this.#digest = {
        value: info.FormDigestValue,
        // A minute early, so it cannot run out on the way.
        expires: Date.now() + (info.FormDigestTimeoutSeconds - 60) * 1000,
      };
    }
    return this.#digest.value;
  }
}
