import { SpeelEntity } from "@speel/core";
import type { Principal } from "@speel/identity";

export class Customer extends SpeelEntity {
  public Title: string | null = null;
  public ContactName: string | null = null;

  // { displayName: "Group" — the customer's site group (a person-or-group column, groups
  //   allowed). Set by Admin's Customer access; empty until the customer is set up. }
  public Group: Principal | null = null;
  public GroupId: number | null = null;
}
