import { defineMigration } from "@speel/migrations";

export default defineMigration("20261210T1456_AddStatuses", {
  up(b) {
    b.createList("ProjectStatuses", { template: "genericList" });
    b.addField("ProjectStatuses", "Issues", (f) =>
      f.note({
        displayName: "Issues / blockers",
        richText: false,
        appendOnly: false,
        numberOfLines: 6,
      }),
    );
    b.addField("ProjectStatuses", "KeyUpdate", (f) =>
      f.text({ displayName: "Key update", maxLength: 255 }),
    );
    b.addField("ProjectStatuses", "Month", (f) =>
      f.text({ displayName: "Month", required: true, maxLength: 7 }),
    );
    b.addField("ProjectStatuses", "NextSteps", (f) =>
      f.note({
        displayName: "Next steps",
        richText: false,
        appendOnly: false,
        numberOfLines: 6,
      }),
    );
    b.addField("ProjectStatuses", "PercentComplete", (f) =>
      f.number({
        displayName: "% complete",
        min: 0,
        max: 100,
        decimalPlaces: 0,
      }),
    );
    b.addField("ProjectStatuses", "Progress", (f) =>
      f.note({
        displayName: "Progress this month",
        richText: false,
        appendOnly: false,
        numberOfLines: 6,
      }),
    );
    b.addField("ProjectStatuses", "Project", (f) =>
      f.lookup({
        displayName: "Project",
        required: true,
        list: "Projects",
        showField: "Title",
        multi: false,
      }),
    );
    b.addField("ProjectStatuses", "Rag", (f) =>
      f.choice(["Green", "Yellow", "Red"], {
        displayName: "RAG",
        fillIn: false,
        displayAs: "RadioButtons",
      }),
    );
    b.addField("ProjectStatuses", "State", (f) =>
      f.choice(["Draft", "Submitted", "Locked"], {
        displayName: "State",
        required: true,
        fillIn: false,
        displayAs: "Dropdown",
      }),
    );
    b.addField("ProjectStatuses", "Title", (f) =>
      f.text({ displayName: "Title", required: true, maxLength: 255 }),
    );
  },
  down(b) {
    b.dropList("ProjectStatuses");
  },
});
