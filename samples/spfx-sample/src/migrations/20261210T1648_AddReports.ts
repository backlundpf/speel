import { defineMigration } from "@speel/migrations";

export default defineMigration("20261210T1648_AddReports", {
  up(b) {
    b.createList("MonthlyReports", { template: "genericList" });
    b.createList("ReportProjects", { template: "genericList" });
    b.addField("MonthlyReports", "FinalisedAt", (f) =>
      f.dateTime({
        displayName: "Finalised at",
        displayFormat: "DateTime",
        friendlyFormat: "Disabled",
      }),
    );
    b.addField("MonthlyReports", "FinalisedBy", (f) =>
      f.user({ displayName: "Finalised by", showField: "Title", multi: false }),
    );
    b.addField("MonthlyReports", "Milestones", (f) =>
      f.note({ displayName: "Significant milestones" }),
    );
    b.addField("MonthlyReports", "Mitigations", (f) =>
      f.note({ displayName: "Mitigation strategies" }),
    );
    b.addField("MonthlyReports", "Month", (f) =>
      f.text({ displayName: "Month", required: true, maxLength: 7 }),
    );
    b.addField("MonthlyReports", "Risks", (f) =>
      f.note({ displayName: "Risk register" }),
    );
    b.addField("MonthlyReports", "State", (f) =>
      f.choice(["Finalising", "Finalised", "Reopened"], {
        displayName: "State",
        required: true,
        fillIn: false,
        displayAs: "Dropdown",
      }),
    );
    b.addField("MonthlyReports", "Summary", (f) =>
      f.note({ displayName: "Executive summary" }),
    );
    b.addField("MonthlyReports", "Tasks", (f) =>
      f.note({ displayName: "Upcoming tasks" }),
    );
    b.addField("MonthlyReports", "Title", (f) =>
      f.text({ displayName: "Title", required: true, maxLength: 255 }),
    );
    b.addField("ReportProjects", "Entry", (f) =>
      f.note({ displayName: "Entry" }),
    );
    b.addField("ReportProjects", "ProjectId", (f) =>
      f.number({ displayName: "Project ID", decimalPlaces: 0 }),
    );
    b.addField("ReportProjects", "Report", (f) =>
      f.lookup({
        displayName: "Report",
        required: true,
        list: "MonthlyReports",
        showField: "Title",
        multi: false,
      }),
    );
    b.addField("ReportProjects", "Title", (f) =>
      f.text({ displayName: "Title", required: true, maxLength: 255 }),
    );
  },
  down(b) {
    // The child list (its lookup points at MonthlyReports) goes first.
    b.dropList("ReportProjects");
    b.dropList("MonthlyReports");
  },
});
