import * as React from "react";
import { useSpeelUI } from "@speel/react";
import { Card } from "../shared/Card";
import { StatusPill } from "../shared/StatusPill";
import { projectLink } from "../shared/href";
import { useAppRoute } from "../useAppRoute";
import type { submissionProgress } from "./progress";

/** Who has submitted for the month: each open project, how its status stands, and a link to
 *  its Status tab. */
export const SubmissionProgress: React.FC<{
  progress: ReturnType<typeof submissionProgress>;
}> = ({ progress }) => {
  const ui = useSpeelUI();
  const [, navigate] = useAppRoute();
  return (
    <div data-feature="reports.progress">
      <Card
        title="Submissions"
        actions={
          <span className="pt-meta">
            {progress.submitted} of {progress.total} submitted
          </span>
        }
      >
        {progress.rows.length === 0 ? (
          <p className="pt-meta">No open projects.</p>
        ) : (
          <ul className="pt-list">
            {progress.rows.map((r) => (
              <li key={r.projectId} className="pt-list-row">
                <span className="pt-grow">
                  <ui.Link
                    href={projectLink(r.projectId, "status")}
                    text={r.title}
                    // A project's status is a place to go Back from.
                    onClick={() =>
                      navigate({
                        view: "projects",
                        project: r.projectId,
                        tab: "status",
                      })
                    }
                  />
                </span>
                {r.state === "None" ? (
                  <span className="pt-meta">None</span>
                ) : (
                  <StatusPill status={r.state} />
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
};
