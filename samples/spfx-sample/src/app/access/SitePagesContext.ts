import { SpeelDocument, type ModelBuilder } from "@speel/core";
import { IdentityDbContext } from "@speel/identity";
import { APP_PAGE } from "./accessModel";

/** A page in the site's Site Pages library: only its file name matters here. */
export class SitePage extends SpeelDocument {}

/**
 * The Site Pages library, for Admin's Customer access alone: it finds the tracker's page so
 * customer groups can be granted Read on it. Never handed to the migrator — the library is
 * SharePoint's own, not the tracker's schema.
 */
export class SitePagesContext extends IdentityDbContext {
  public pages = this.set(SitePage);

  protected override onModelCreating(builder: ModelBuilder): void {
    super.onModelCreating(builder);
    builder.entity(SitePage, (b) => {
      b.toList("Site Pages");
    });
  }

  /** The tracker page's list-item id, or null when the library has no such page. */
  async appPageIdAsync(): Promise<number | null> {
    const page = await this.pages
      .where((b) => b.FileLeafRef.eq(APP_PAGE))
      .firstOrDefaultAsync();
    return page?.Id ?? null;
  }
}

/** The Site Pages library's title, as identity addresses it. */
export const SITE_PAGES_LIST = "Site Pages";
