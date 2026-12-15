import * as React from "react";
// Speel gap "Icon": file-type glyphs from Fluent's icon font.
import { FontIcon } from "@fluentui/react";
import { SpeelTable, useSpeelUI, type SpeelTableProps } from "@speel/react";
import { ProjectArtifact } from "../../entities/ProjectArtifact";
import { relativeToCustomer } from "../access/accessModel";
import { fileIconName } from "../workspace/fileType";

/**
 * A project's files: each name opens the file in SharePoint, beside its folder — relative to
 * the customer's own folder, which people never see — its title and when it changed.
 */
export const FilesTable: React.FC<{
  files: ProjectArtifact[];
  /** The project's customer: its folder segment is hidden from the paths. */
  customerId?: number | null;
  /** The toolbar row's main action. */
  toolbar?: React.ReactNode;
  rowActions?: SpeelTableProps<ProjectArtifact>["rowActions"];
}> = ({ files, customerId, toolbar, rowActions }) => {
  const ui = useSpeelUI();
  const shownFolder = (dir: string | null | undefined): string =>
    relativeToCustomer(dir, "ProjectArtifacts", customerId);
  return (
    <SpeelTable
      of={ProjectArtifact}
      items={files}
      width="100%"
      {...(toolbar ? { toolbar } : {})}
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
      {...(rowActions ? { rowActions } : {})}
    />
  );
};
