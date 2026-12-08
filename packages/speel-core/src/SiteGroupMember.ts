import { Entity, Key } from "./ModelBuilder/EntityTypeBuilder.js";
import { ManyToOne } from "./ModelBuilder/navigations/relationshipDecorators.js";
import { SiteGroup } from "./SiteGroup.js";
import { SiteUser } from "./SiteUser.js";

/**
 * One user's membership in one SharePoint group — a join row, the way any database
 * would store membership. `SiteGroup.Members` is the inverse collection over it, so a
 * group's members load through the include tree:
 * `include((g) => g.Members).thenInclude((m) => m.User)`.
 *
 * Read-only, like every provider source; membership writes are `@speel/identity`'s
 * (`identity.groups.addMember` / `removeMember`). A provider answers it by `GroupId`
 * only. A group whose membership the current user may not see yields no rows — its
 * `SiteGroup.CanCurrentUserViewMembership` is `false`, which is how a caller tells
 * hidden from empty.
 */
@Entity({ source: { kind: "provider", key: "siteGroupMembers" } })
export class SiteGroupMember {
  /** Synthesized by the provider from the group and user ids; opaque. */
  @Key public Id?: number = undefined;

  @ManyToOne(() => SiteGroup, {
    foreignKey: "GroupId",
    inverse: (g) => g.Members,
    systemGenerated: true,
  })
  readonly Group?: SiteGroup = undefined;
  readonly GroupId?: number = undefined;

  @ManyToOne(() => SiteUser, { foreignKey: "UserId", systemGenerated: true })
  readonly User?: SiteUser = undefined;
  readonly UserId?: number = undefined;
}
