import type { FormSection } from "@speel/react";

/** The project form's sections — create, edit and view share them. */
export const PROJECT_SECTIONS: FormSection[] = [
  {
    title: "Basics",
    fields: ["Title", "Objective", "Status", "Priority", "DueDate"],
  },
  { title: "Team", fields: ["Owner", "Reviewers"] },
  {
    title: "Details",
    fields: ["Budget", "RepoUrl", "IsPublic", "Description"],
  },
  { title: "Categorization", fields: ["Program", "Tags"] },
];
