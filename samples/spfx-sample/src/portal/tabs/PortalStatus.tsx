import * as React from "react";
import { useSpeelUI } from "@speel/react";
import { StatusHistory } from "../../app/shared/StatusHistory";
import type { PortalStatuses } from "../PortalWorkspace";

/** A project's submitted and locked statuses, newest first. No form. */
export const PortalStatus: React.FC<{
  statuses: PortalStatuses;
  onRetry: () => void;
}> = ({ statuses, onRetry }) => {
  const ui = useSpeelUI();
  if (statuses === null) return <ui.Spinner label="Loading status…" />;
  if (statuses === "failed")
    return (
      <div className="pt-empty" role="alert">
        <p className="pt-prose">Could not load statuses.</p>
        <ui.Button
          text="Retry"
          iconName="Refresh"
          appearance="secondary"
          onClick={onRetry}
        />
      </div>
    );
  return <StatusHistory statuses={statuses} />;
};
