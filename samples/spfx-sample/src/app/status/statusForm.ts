import type { FormSection } from "@speel/react";

/** The status form — the open month's card, and a past month read-only. Title, Month and
 *  State are set by the app, never typed. */
export const STATUS_SECTIONS: FormSection[] = [
  { title: "Summary", fields: ["Rag", "PercentComplete", "KeyUpdate"] },
  { title: "Detail", fields: ["Progress", "Issues", "NextSteps"] },
];
