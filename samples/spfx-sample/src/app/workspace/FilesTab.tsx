import * as React from "react";
// Speel gap "Icon": file-type and empty-state glyphs from Fluent's icon font.
import { FontIcon } from "@fluentui/react";
import {
  SpeelTable,
  useOverlays,
  useSpeelContext,
  useSpeelUI,
} from "@speel/react";
import type { Project } from "../../entities/Project";
import { ProjectArtifact } from "../../entities/ProjectArtifact";
import { errMsg } from "../shared/errors";
import { useConfirmDelete } from "../shared/useConfirmDelete";
import { placement, relativeToCustomer } from "../access/accessModel";
import { fileIconName } from "./fileType";

/**
 * A project's files: what is there, where, and a way to add, describe and remove them. It
 * loads its own rows so that, with none, it can show one quiet block instead of an empty
 * table's search box and count.
 */
export const FilesTab: React.FC<{ project: Project }> = ({ project }) => {
  const ui = useSpeelUI();
  const db = useSpeelContext();
  const { showDocumentForm, toast } = useOverlays();
  const confirmDelete = useConfirmDelete();
  const [files, setFiles] = React.useState<ProjectArtifact[] | null>(null);
  // Why the rows could not be read: shown in place of the library, never as "no files".
  const [loadError, setLoadError] = React.useState<string | null>(null);
  // Once rows have shown, a failed refresh keeps them and says so in a toast.
  const loaded = React.useRef(false);
  const projectId = project.Id ?? 0;
  // A customer project's files sit under its customer's folder; people see the rest.
  const shownFolder = (dir: string | null | undefined): string =>
    relativeToCustomer(dir, "ProjectArtifacts", project.CustomerId);

  const alive = React.useRef(true);
  React.useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );
  const reload = React.useCallback(async (): Promise<void> => {
    try {
      const rows = await db
        .set(ProjectArtifact)
        .where((a) => a.ProjectId.eq(projectId))
        .orderBy((a) => a.FileDirRef, "asc")
        .toArrayAsync();
      if (alive.current) {
        loaded.current = true;
        setLoadError(null);
        setFiles([...rows]);
      }
    } catch (e) {
      if (!alive.current) return;
      if (loaded.current)
        toast.error(errMsg(e), { title: "Could not refresh files" });
      else setLoadError(errMsg(e));
    }
  }, [db, projectId, toast]);
  const retry = (): void => {
    setLoadError(null);
    setFiles(null);
    void reload();
  };
  React.useEffect(() => {
    void reload();
  }, [reload]);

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
      ...placement(project),
    });
    if (action === "submit") {
      toast.success("File uploaded");
      void reload();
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
      void reload();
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
    // The deleted row stays tracked by this context until re-read; drop it here.
    if (deleted) setFiles((f) => f && f.filter((r) => r.Id !== a.Id));
  };

  const uploadButton = (
    <ui.Button
      text="Upload file"
      iconName="Upload"
      appearance="primary"
      onClick={() => void upload()}
    />
  );

  return (
    <div data-feature="files.library">
      {loadError !== null && files === null ? (
        <div className="pt-empty" role="alert">
          <FontIcon
            iconName="ErrorBadge"
            className="pt-empty-icon"
            aria-hidden
          />
          <h3 className="pt-card-title">Could not load files</h3>
          <p className="pt-meta">{loadError}</p>
          <ui.Button text="Retry" iconName="Refresh" onClick={retry} />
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
            Briefs, specs and sign-offs for this project live here.
          </p>
          {uploadButton}
        </div>
      ) : (
        <SpeelTable
          of={ProjectArtifact}
          items={files}
          width="100%"
          toolbar={uploadButton}
          search={{ placeholder: "Search files" }}
          columns={(a) => [
            {
              key: "file",
              header: "File",
              render: (r) => (
                <span className="pt-file">
                  <FontIcon
                    iconName={fileIconName(r.FileLeafRef)}
                    className="pt-file-icon"
                    aria-hidden
                  />
                  {r.FileLeafRef && r.FileRef ? (
                    <ui.Link
                      href={r.FileRef}
                      text={r.FileLeafRef}
                      target="_blank"
                    />
                  ) : (
                    <span>—</span>
                  )}
                  {shownFolder(r.FileDirRef) && (
                    <span className="pt-meta">{shownFolder(r.FileDirRef)}</span>
                  )}
                </span>
              ),
              // The folder reads as a muted path beside the name; files sort by it.
              exportValue: (r) =>
                [shownFolder(r.FileDirRef), r.FileLeafRef]
                  .filter(Boolean)
                  .join("/"),
              sortValue: (r) =>
                `${shownFolder(r.FileDirRef)}/${r.FileLeafRef ?? ""}`,
              defaultWidth: 320,
              grow: 2,
              cellTitle: false,
            },
            a.Title,
            a.Modified,
          ]}
          rowActions={{
            onEdit: (a) => void edit(a),
            onDelete: (a) => void remove(a),
          }}
        />
      )}
    </div>
  );
};
