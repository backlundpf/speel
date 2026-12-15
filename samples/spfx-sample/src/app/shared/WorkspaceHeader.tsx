import * as React from "react";
import { useOverlays, useSpeelUI } from "@speel/react";
import type { Project } from "../../entities/Project";
import { errMsg } from "./errors";
import { hrefWith, projectLink } from "./href";
import { StatusPill } from "./StatusPill";
import { PersonaName } from "./PersonaName";
import { shortDate } from "./dates";
import type { HealthView } from "../status/reportedHealth";
import { ProjectHealthBadge } from "../status/ProjectHealthBadge";

/** One of the header's facts: a muted label, then its value. */
const Fact: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children,
}) => (
  <li>
    <span className="pt-fact-label">{label}</span> {children}
  </li>
);

/** Copies the link to a project's workspace, and says whether it could. */
export function useCopyProjectLink(projectId: number): () => Promise<void> {
  const { toast } = useOverlays();
  return async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(projectLink(projectId));
      toast.success("Link copied");
    } catch (e) {
      toast.error(errMsg(e), { title: "Could not copy the link" });
    }
  };
}

/**
 * A project workspace's header: the way back to the projects, the title with its status and
 * health, the actions the host offers, and the project's facts.
 */
export const WorkspaceHeader: React.FC<{
  project: Project;
  /** The project's health; nothing while its statuses load. */
  health: HealthView | null;
  /** The host's actions, at the end of the title row. */
  actions?: React.ReactNode;
  /** The breadcrumb's Projects link. */
  onBack: () => void;
}> = ({ project, health, actions, onBack }) => {
  const ui = useSpeelUI();
  const today = new Date();
  const title = project.Title?.trim() || "(Untitled project)";
  return (
    <div data-feature="workspace.header" className="pt-ws-header">
      <nav aria-label="Breadcrumb" className="pt-breadcrumb">
        <ui.Link
          href={hrefWith({
            project: null,
            tab: null,
            tasks: null,
            risks: null,
          })}
          text="Projects"
          onClick={onBack}
        />
        <span aria-hidden className="pt-meta">
          ›
        </span>
      </nav>
      <div className="pt-title-row">
        <h2 className="pt-title">{title}</h2>
        <StatusPill status={project.Status} />
        {/* Nothing until the statuses load, so the schedule's health never flashes first. */}
        {health && <ProjectHealthBadge view={health} today={today} />}
        {actions && <div className="pt-toolbar-end">{actions}</div>}
      </div>
      <ul aria-label="Project facts" className="pt-facts">
        <li>
          <PersonaName person={project.Owner} empty="No owner yet" />
        </li>
        <Fact label="Due">
          {project.DueDate ? shortDate(project.DueDate, today) : "—"}
        </Fact>
        <Fact label="Priority">{project.Priority ?? "—"}</Fact>
        <Fact label="Program">{project.Program?.Title ?? "—"}</Fact>
      </ul>
    </div>
  );
};
