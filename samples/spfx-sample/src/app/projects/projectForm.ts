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
  // Customer before Program: a customer project's program is one of that customer's.
  { title: "Categorization", fields: ["Customer", "Program", "Tags"] },
];
