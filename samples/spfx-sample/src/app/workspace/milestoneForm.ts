import type { FormSection } from "@speel/react";

/** The milestone form — create, edit and view share it. The project is implied. */
export const MILESTONE_SECTIONS: FormSection[] = [
  {
    title: "Milestone",
    fields: [
      "Title",
      "Status",
      "PlannedDate",
      "ForecastDate",
      "ActualDate",
      "Significant",
    ],
  },
];
