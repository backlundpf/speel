import type { FormSection } from "@speel/react";

/** The project form's sections — create, edit and view share them. */
export const PROJECT_SECTIONS: FormSection[] = [
  {
    // The team belongs with the basics: who owns it is as basic as when it is due.
    title: "Basics",
    fields: [
      "Title",
      "Status",
      "Priority",
      "DueDate",
      "Owner",
      "Reviewers",
      "Objective",
    ],
  },
  {
    title: "Details",
    fields: ["Budget", "RepoUrl", "IsPublic", "Description"],
  },
  { title: "Categorization", fields: ["Program", "Tags"] },
];
