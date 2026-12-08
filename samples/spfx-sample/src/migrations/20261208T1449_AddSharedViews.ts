import { defineMigration } from "@speel/migrations";

export default defineMigration("20261208T1449_AddSharedViews", {
  up(b) {
    b.createList("Speel Shared Views", { template: "genericList" });
    b.addField("Speel Shared Views", "Descriptor", (f) =>
      f.note({
        displayName: "Descriptor",
        richText: false,
        appendOnly: false,
        numberOfLines: 6,
      }),
    );
    b.addField("Speel Shared Views", "TableId", (f) =>
      f.text({ displayName: "TableId", maxLength: 255 }),
    );
    b.addField("Speel Shared Views", "Title", (f) =>
      f.text({ displayName: "Title", maxLength: 255 }),
    );
  },
  down(b) {
    b.dropList("Speel Shared Views");
  },
});
