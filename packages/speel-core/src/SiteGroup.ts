import { Entity } from "./ModelBuilder/EntityTypeBuilder.js";
import { BooleanField } from "./ModelBuilder/fieldTypes/BooleanFieldBuilder.js";
import { TextField } from "./ModelBuilder/fieldTypes/TextFieldBuilder.js";
import {
  ManyToOne,
  OneToMany,
} from "./ModelBuilder/navigations/relationshipDecorators.js";
import { Principal } from "./Principal.js";
import { SiteGroupMember } from "./SiteGroupMember.js";

/** A SharePoint group (`web/sitegroups`). Everything that source returns is `PrincipalType` 8. */
@Entity({ source: { kind: "provider", key: "siteGroups" } })
export class SiteGroup extends Principal {
  @TextField() public Description?: string = undefined;
  @TextField() public OwnerTitle?: string = undefined;
  /**
   * Whether the current user may see who is in this group. When `false`, `Members`
   * loads as `[]` — hidden, not empty.
   */
  @BooleanField() public CanCurrentUserViewMembership?: boolean = undefined;

  /** The group's membership rows; `thenInclude((m) => m.User)` reaches the users. */
  @OneToMany(() => SiteGroupMember, { inverse: (m) => m.Group })
  readonly Members?: SiteGroupMember[] = undefined;

  /** The group's owner: a user or a group (often itself), so `PrincipalType` discriminates. */
  @ManyToOne(() => Principal, { foreignKey: "OwnerId", systemGenerated: true })
  readonly Owner?: Principal = undefined;
  readonly OwnerId?: number = undefined;
}
