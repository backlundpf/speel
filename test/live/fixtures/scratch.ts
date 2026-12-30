import { PREFIX } from "../helpers/prefix.ts";
import type { Rest } from "./rest.ts";

export interface ScratchList {
  title: string;
  id: string;
}

export interface ScratchGroup {
  title: string;
  id: number;
}

export interface ListOptions {
  /**
   * Give the list permissions of its own, copied from the web. Required for any list that sees a
   * grant: one aimed at something that inherits lands on its nearest unique parent, which is then
   * this list and not the web.
   */
  unique?: boolean;
  /** SharePoint's template number: 100 for a list, 101 for a document library. */
  template?: 100 | 101;
}

/** Only what this suite can have made: the prefix, then a time in milliseconds. */
const OURS = new RegExp(`^${PREFIX}\\d{13}-`);

const listPath = (title: string) => `web/lists/getByTitle('${title}')`;

/** The lists and groups a run makes on the site, and how it gets rid of them. */
export class Scratch {
  readonly #prefix = `${PREFIX}${Date.now()}-`;
  readonly #lists = new Map<string, Promise<ScratchList>>();
  readonly #groups = new Map<string, Promise<ScratchGroup>>();

  constructor(private readonly rest: Rest) {}

  /** The scratch list of this name, made on first use and shared by the checks that follow. */
  list(name: string, options: ListOptions = {}): Promise<ScratchList> {
    return this.#once(this.#lists, name, async () => {
      const title = this.title(name);
      const made = await this.rest.post<{ Id: string }>("web/lists", {
        Title: title,
        BaseTemplate: options.template ?? 100,
      });
      if (options.unique) {
        await this.rest.post(
          `${listPath(title)}/breakroleinheritance(copyRoleAssignments=true,clearSubscopes=false)`,
        );
      }
      return { title, id: made!.Id };
    });
  }

  group(name: string): Promise<ScratchGroup> {
    return this.#once(this.#groups, name, async () => {
      const title = this.title(name);
      const made = await this.rest.post<{ Id: number }>("web/sitegroups", {
        Title: title,
      });
      return { title, id: made!.Id };
    });
  }

  /** A title in this run's name, for something a check creates through speel. */
  title(name: string): string {
    return this.#prefix + name;
  }

  /** Adds rows titled `titles`, and returns their ids in that order. */
  async rows(list: ScratchList, ...titles: string[]): Promise<number[]> {
    const ids: number[] = [];
    for (const Title of titles) {
      const made = await this.rest.post<{ Id: number }>(
        `${listPath(list.title)}/items`,
        { Title },
      );
      ids.push(made!.Id);
    }
    return ids;
  }

  /**
   * Deletes everything any run has left on the site, going by title alone, so that it also covers
   * a run that was killed and one that failed halfway through making something. One thing that
   * will not go does not keep the rest: everything is tried, up to three times.
   */
  async sweep(): Promise<void> {
    let errors: string[] = [];
    for (let attempt = 1; attempt <= 3; attempt++) {
      const { lists, groups } = await this.#found();
      if (lists.length + groups.length === 0) return;
      errors = [];
      const attemptTo = async (
        title: string,
        remove: () => Promise<unknown>,
      ) => {
        await remove().catch((error: Error) =>
          errors.push(`${title}: ${error.message}`),
        );
      };
      for (const { title } of lists) {
        await attemptTo(title, () => this.rest.delete(listPath(title)));
      }
      for (const { id, title } of groups) {
        await attemptTo(title, () =>
          this.rest.post(`web/sitegroups/removebyid(${id})`),
        );
      }
    }
    const { lists, groups } = await this.#found();
    const left = [...lists, ...groups].map(({ title }) => title);
    if (left.length > 0) {
      throw new Error(
        `Still on the site after cleaning up: ${left.join(", ")}\n${errors.join("\n")}`,
      );
    }
  }

  async #found(): Promise<{ lists: ScratchList[]; groups: ScratchGroup[] }> {
    const lists = await this.rest.get<{
      value: { Id: string; Title: string }[];
    }>("web/lists?$select=Id,Title&$top=5000");
    const groups = await this.rest.get<{
      value: { Id: number; Title: string }[];
    }>("web/sitegroups?$select=Id,Title&$top=5000");
    return {
      lists: lists.value
        .filter(({ Title }) => OURS.test(Title))
        .map(({ Id, Title }) => ({ id: Id, title: Title })),
      groups: groups.value
        .filter(({ Title }) => OURS.test(Title))
        .map(({ Id, Title }) => ({ id: Id, title: Title })),
    };
  }

  #once<T>(
    made: Map<string, Promise<T>>,
    name: string,
    make: () => Promise<T>,
  ): Promise<T> {
    let pending = made.get(name);
    if (pending === undefined) {
      pending = make();
      made.set(name, pending);
    }
    return pending;
  }
}
