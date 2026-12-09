import type { FormSection } from "@speel/react";

/** The task form's sections — create, edit and view share them. The project is implied by
 *  the workspace the task is opened from, so it is not a field here. */
export const TASK_SECTIONS: FormSection[] = [
  { title: "Basics", fields: ["Title", "Status", "AssignedTo", "DueDate"] },
  { title: "Effort", fields: ["EstimateHours", "IsBillable", "Cost"] },
  { title: "Details", fields: ["Details", "Labels", "Tags"] },
];
