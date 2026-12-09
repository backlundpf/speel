import * as React from "react";
// Speel gap "Icon": the adapter has no icon primitive; Fluent's icon font in both skins.
import { FontIcon } from "@fluentui/react";
import { HEALTH_LABEL, type Health } from "../projects/health";

const ICON: Record<Health, string | undefined> = {
  late: "Warning",
  "due-soon": "Clock",
  "on-track": "Completed",
  done: "CheckMark",
  none: undefined,
};

/** How something stands against its date: an icon and a word, in the success, warning or
 *  danger token — so colour is never the only signal. `label` replaces the word ("Overdue",
 *  "1 overdue"). */
export const HealthBadge: React.FC<{ health: Health; label?: string }> = ({
  health,
  label,
}) => {
  const icon = ICON[health];
  return (
    <span className="pt-health" data-health={health}>
      {icon && (
        <FontIcon iconName={icon} className="pt-health-icon" aria-hidden />
      )}
      <span>{label ?? HEALTH_LABEL[health]}</span>
    </span>
  );
};
