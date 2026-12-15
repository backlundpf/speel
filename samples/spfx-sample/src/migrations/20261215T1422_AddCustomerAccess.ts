import { defineMigration } from "@speel/migrations";

export default defineMigration("20261215T1422_AddCustomerAccess", {
  up(b) {
    b.addField("Customers", "Group", (f) =>
      f.user({ displayName: "Group", showField: "Title", multi: false }),
    );
    b.addField("Projects", "Customer", (f) =>
      f.lookup({
        displayName: "Customer",
        list: "Customers",
        showField: "Title",
        multi: false,
      }),
    );
  },
  down(b) {
    b.dropField("Customers", "Group");
    b.dropField("Projects", "Customer");
  },
});
