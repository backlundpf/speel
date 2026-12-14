import { defineMigration } from "@speel/migrations";

export default defineMigration("20261209T2342_AddRisks", {
  up(b) {
    b.createList("Mitigations", { template: "genericList" });
    b.createList("Risks", { template: "genericList" });
    b.addField("Mitigations", "ActionPlan", (f) =>
      f.note({
        displayName: "Action plan",
        required: true,
        richText: false,
        appendOnly: false,
        numberOfLines: 6,
      }),
    );
    b.addField("Mitigations", "DueDate", (f) =>
      f.dateTime({
        displayName: "Due date",
        displayFormat: "DateOnly",
        friendlyFormat: "Disabled",
      }),
    );
    b.addField("Mitigations", "Owner", (f) =>
      f.user({ displayName: "Owner", showField: "Title", multi: false }),
    );
    b.addField("Mitigations", "Risk", (f) =>
      f.lookup({
        displayName: "Risk",
        required: true,
        list: "Risks",
        showField: "Title",
        multi: false,
      }),
    );
    b.addField("Mitigations", "Status", (f) =>
      f.choice(["Not started", "In progress", "Done"], {
        displayName: "Status",
        required: true,
        fillIn: false,
        displayAs: "Dropdown",
      }),
    );
    b.addField("Mitigations", "Strategy", (f) =>
      f.choice(["Avoid", "Reduce", "Transfer", "Accept"], {
        displayName: "Strategy",
        required: true,
        fillIn: true,
        displayAs: "RadioButtons",
      }),
    );
    b.addField("Risks", "ClosedDate", (f) =>
      f.dateTime({
        displayName: "Closed date",
        displayFormat: "DateOnly",
        friendlyFormat: "Disabled",
      }),
    );
    b.addField("Risks", "Description", (f) =>
      f.note({
        displayName: "Description",
        richText: false,
        appendOnly: false,
        numberOfLines: 6,
      }),
    );
    b.addField("Risks", "Impact", (f) =>
      f.choice(["High", "Medium", "Low"], {
        displayName: "Impact",
        required: true,
        fillIn: false,
        displayAs: "RadioButtons",
      }),
    );
    b.addField("Risks", "IsOpen", (f) => f.boolean({ displayName: "Open" }));
    b.addField("Risks", "Likelihood", (f) =>
      f.choice(["High", "Medium", "Low"], {
        displayName: "Likelihood",
        required: true,
        fillIn: false,
        displayAs: "RadioButtons",
      }),
    );
    b.addField("Risks", "Owner", (f) =>
      f.user({ displayName: "Owner", showField: "Title", multi: false }),
    );
    b.addField("Risks", "Project", (f) =>
      f.lookup({
        displayName: "Project",
        required: true,
        list: "Projects",
        showField: "Title",
        multi: false,
      }),
    );
    b.addField("Risks", "Title", (f) =>
      f.text({ displayName: "Title", required: true, maxLength: 120 }),
    );
  },
  down(b) {
    b.dropList("Mitigations");
    b.dropList("Risks");
  },
});
