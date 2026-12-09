import * as React from "react";
import { SpeelForm, useOverlays } from "@speel/react";
import type { Project } from "../../entities/Project";
import { PROJECT_SECTIONS } from "../projects/projectForm";

/** The project itself: its form, read first, edited in place. */
export const OverviewTab: React.FC<{
  project: Project;
  onSaved: () => void;
}> = ({ project, onSaved }) => {
  const { toast } = useOverlays();
  return (
    <div data-feature="workspace.overview">
      <SpeelForm
        entity={project}
        mode="view"
        allowEdit
        sections={PROJECT_SECTIONS}
        onSaved={() => {
          toast.success("Project saved");
          onSaved();
        }}
      />
    </div>
  );
};
