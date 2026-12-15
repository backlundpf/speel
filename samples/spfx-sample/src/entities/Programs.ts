import { SpeelEntity } from "@speel/core";
import { Project } from "./Project";
import { Customer } from "./Customer";

// { list: "Programs" }
export class Programs extends SpeelEntity {
  // { displayName: "Title", required: true }
  public Title: string | null = null;

  public Customer?: Customer;
  // FK of Customer (inferred from the hasOne); empty for an internal program.
  public CustomerId: number | null = null;

  public OwnedProjects?: Project[] | null = null;
}
