import * as React from "react";
import type { ProjectStatus } from "../../entities/ProjectStatus";
import { Card } from "../shared/Card";
import { StatusTable } from "../shared/StatusHistory";
import { pastMonths } from "./statusRules";

/**
 * The months before the open ones, newest first, one status each. A month opens its status read-only in
 * a panel.
 */
export const PastMonths: React.FC<{
  rows: readonly ProjectStatus[];
  /** The open months: they are cards above, not rows here. */
  open: readonly string[];
}> = ({ rows, open }) => {
  const past = pastMonths(rows, open, new Date());
  return (
    <div data-feature="status.history">
      <Card title="Past months">
        {past.length === 0 ? (
          <p className="pt-meta">No earlier months yet.</p>
        ) : (
          <StatusTable rows={past} />
        )}
      </Card>
    </div>
  );
};
