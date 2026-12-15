import * as React from "react";
// Speel gap "Icon": empty-state glyphs from Fluent's icon font.
import { FontIcon } from "@fluentui/react";
import { useSpeelContext, useSpeelUI } from "@speel/react";
import type { Project } from "../../entities/Project";
import { ProjectArtifact } from "../../entities/ProjectArtifact";
import { errMsg } from "../../app/shared/errors";
import { FilesTable } from "../../app/shared/FilesTable";

/** A project's files, each opening in SharePoint. Nothing to add, change or remove. */
export const PortalFiles: React.FC<{ project: Project }> = ({ project }) => {
  const ui = useSpeelUI();
  const db = useSpeelContext();
  const [files, setFiles] = React.useState<ProjectArtifact[] | null>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [attempt, setAttempt] = React.useState(0);
  const projectId = project.Id ?? 0;

  React.useEffect(() => {
    let live = true;
    db.set(ProjectArtifact)
      .where((a) => a.ProjectId.eq(projectId))
      .orderBy((a) => a.FileDirRef, "asc")
      .toArrayAsync()
      .then((rows) => {
        if (live) setFiles([...rows]);
      })
      .catch((e) => {
        if (live) setLoadError(errMsg(e));
      });
    return () => {
      live = false;
    };
  }, [db, projectId, attempt]);

  return (
    <div>
      {loadError !== null ? (
        <div className="pt-empty" role="alert">
          <FontIcon
            iconName="ErrorBadge"
            className="pt-empty-icon"
            aria-hidden
          />
          <h3 className="pt-card-title">Could not load files</h3>
          <p className="pt-meta">{loadError}</p>
          <ui.Button
            text="Retry"
            iconName="Refresh"
            onClick={() => {
              setLoadError(null);
              setFiles(null);
              setAttempt((n) => n + 1);
            }}
          />
        </div>
      ) : files === null ? (
        <ui.Spinner label="Loading files…" />
      ) : files.length === 0 ? (
        <div className="pt-empty">
          <FontIcon
            iconName="FabricFolder"
            className="pt-empty-icon"
            aria-hidden
          />
          <h3 className="pt-card-title">No files yet</h3>
          <p className="pt-meta">
            The project&apos;s briefs, specs and sign-offs appear here.
          </p>
        </div>
      ) : (
        <FilesTable files={files} customerId={project.CustomerId} />
      )}
    </div>
  );
};
