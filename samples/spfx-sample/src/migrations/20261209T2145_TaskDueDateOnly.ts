import { defineMigration } from "@speel/migrations";

export default defineMigration("20261209T2145_TaskDueDateOnly", {
  up(b) {
    b.alterField("Tasks", "DueDate", (f) =>
      f.dateTime({
        displayName: "Due Date",
        displayFormat: "DateOnly",
        friendlyFormat: "Disabled",
      }),
    );
  },
  down(b) {
    b.alterField("Tasks", "DueDate", (f) =>
      f.dateTime({
        displayName: "Due Date",
        displayFormat: "DateTime",
        friendlyFormat: "Disabled",
      }),
    );
  },
});
