import * as React from "react";
import {
  SpeelEntityTable,
  useOverlays,
  useSpeelUI,
  type SpeelEntityTableHandle,
} from "@speel/react";
import type { Project } from "../../entities/Project";
import { ProjectArtifact } from "../../entities/ProjectArtifact";
import { useConfirmDelete } from "../shared/useConfirmDelete";
import { relativeFolder } from "./folders";

/** A project's files: what is there, where, and a way to add, describe and remove them. */
export const FilesTab: React.FC<{ project: Project }> = ({ project }) => {
  const ui = useSpeelUI();
  const { showDocumentForm, toast } = useOverlays();
  const confirmDelete = useConfirmDelete();
  const tableRef = React.useRef<SpeelEntityTableHandle>(null);
  const reload = (): void => void tableRef.current?.reload();
  const projectId = project.Id ?? 0;

  const upload = async (): Promise<void> => {
    // Pre-set nav + FK: relationship fixup carries the project at save (nav wins). The
    // form's Folder input places the file.
    const draft = Object.assign(new ProjectArtifact(), {
      Project: project,
      ProjectId: project.Id ?? null,
    });
    const { action } = await showDocumentForm({
      surface: "modal",
      title: "Upload file",
      entity: draft,
      mode: "create",
    });
    if (action === "submit") {
      toast.success("File uploaded");
      reload();
    }
  };
  const edit = async (a: ProjectArtifact): Promise<void> => {
    const { action } = await showDocumentForm({
      surface: "modal",
      title: `Edit: ${a.Title ?? a.FileLeafRef ?? ""}`,
      entity: a,
      mode: "edit",
    });
    if (action === "submit") {
      toast.success("File saved");
      reload();
    }
  };
  const remove = async (a: ProjectArtifact): Promise<void> => {
    const deleted = await confirmDelete({
      title: "Delete file?",
      message: `"${a.FileLeafRef ?? a.Title ?? "This file"}" goes to the site recycle bin.`,
      label: "Deleting file…",
      run: async (scope) => {
        const row = await scope.set(ProjectArtifact).findAsync(a.Id ?? 0);
        if (row) scope.set(ProjectArtifact).remove(row);
      },
      done: "File deleted",
    });
    if (deleted) reload();
  };

  return (
    <div data-feature="files.library">
      <div style={{ marginBottom: 12 }}>
        <ui.Button
          text="Upload file"
          appearance="primary"
          onClick={() => void upload()}
        />
      </div>
      <SpeelEntityTable
        ref={tableRef}
        of={ProjectArtifact}
        query={(s) =>
          s
            .where((a) => a.ProjectId.eq(projectId))
            .orderBy((a) => a.FileDirRef, "asc")
        }
        search={{ placeholder: "Search files" }}
        columns={(a) => [
          a.Title,
          {
            key: "file",
            header: "File",
            render: (r) =>
              r.FileLeafRef && r.FileRef ? (
                <ui.Link
                  href={r.FileRef}
                  text={r.FileLeafRef}
                  target="_blank"
                />
              ) : (
                <span>—</span>
              ),
          },
          {
            key: "folder",
            header: "Folder",
            render: (r) => relativeFolder(r.FileDirRef) || "(top level)",
            sortValue: (r) => relativeFolder(r.FileDirRef),
          },
          a.Modified,
        ]}
        rowActions={{
          onEdit: (a) => void edit(a),
          onDelete: (a) => void remove(a),
        }}
        emptyMessage="No files yet — upload one."
        loadingMessage="Loading files…"
      />
    </div>
  );
};
