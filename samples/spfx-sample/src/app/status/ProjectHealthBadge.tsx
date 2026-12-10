import * as React from "react";
import { HealthBadge } from "../shared/HealthBadge";
import { monthShort } from "./months";
import { RagBadge } from "./RagBadge";
import type { HealthView } from "./reportedHealth";

/** A project's health: the reported RAG with its month ("Yellow · Nov"), or — with nothing
 *  submitted — the schedule's health, labelled as such. */
export const ProjectHealthBadge: React.FC<{
  view: HealthView;
  today: Date;
}> = ({ view, today }) =>
  view.kind === "reported" ? (
    <RagBadge rag={view.rag} suffix={monthShort(view.month, today)} />
  ) : (
    <span className="pt-cell-row">
      <HealthBadge health={view.health} />
      {view.health !== "none" && <span className="pt-meta">· schedule</span>}
    </span>
  );
