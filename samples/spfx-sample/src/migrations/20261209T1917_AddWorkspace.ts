import { defineMigration } from "@speel/migrations";

export default defineMigration("20261209T1917_AddWorkspace", {
  up(b) {
    b.createList("Milestones", { template: "genericList" });
    b.addField("Milestones", "ActualDate", (f) =>
      f.dateTime({
        displayName: "Actual date",
        displayFormat: "DateOnly",
        friendlyFormat: "Disabled",
      }),
    );
    b.addField("Milestones", "ForecastDate", (f) =>
      f.dateTime({
        displayName: "Forecast date",
        displayFormat: "DateOnly",
        friendlyFormat: "Disabled",
      }),
    );
    b.addField("Milestones", "PlannedDate", (f) =>
      f.dateTime({
        displayName: "Planned date",
        required: true,
        displayFormat: "DateOnly",
        friendlyFormat: "Disabled",
      }),
    );
    b.addField("Milestones", "Project", (f) =>
      f.lookup({
        displayName: "Project",
        required: true,
        list: "Projects",
        showField: "Title",
        multi: false,
      }),
    );
    b.addField("Milestones", "Significant", (f) =>
      f.boolean({ displayName: "Significant (reported)" }),
    );
    b.addField("Milestones", "Status", (f) =>
      f.choice(["Planned", "On Track", "At Risk", "Complete"], {
        displayName: "Status",
        required: true,
        fillIn: false,
        displayAs: "Dropdown",
      }),
    );
    b.addField("Milestones", "Title", (f) =>
      f.text({ displayName: "Milestone", required: true, maxLength: 120 }),
    );
    b.addField("Projects", "Objective", (f) =>
      f.note({
        displayName: "Objective",
        richText: false,
        appendOnly: false,
        numberOfLines: 6,
      }),
    );
    b.addField("Tasks", "AssignedTo", (f) =>
      f.user({ displayName: "Assigned to", showField: "Title", multi: false }),
    );
  },
  down(b) {
    b.dropList("Milestones");
    b.dropField("Projects", "Objective");
    b.dropField("Tasks", "AssignedTo");
  },
});
