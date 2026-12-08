import * as React from "react";
import { SpeelTable, useSpeelUI } from "@speel/react";
import type { ProjectDashboardContext } from "../../speel/ProjectDashboardContext";
import type { Project } from "../../entities/Project";
import { Programs } from "../../entities/Programs";

/** Distinct tag titles across every project a program owns — needs both include depths. */
const tagsInPlay = (program: Programs): string[] => {
  const seen = new Set<string>();
  for (const project of program.OwnedProjects ?? []) {
    for (const tag of project.Tags ?? []) {
      if (tag.Title) seen.add(tag.Title);
    }
  }
  return [...seen].sort();
};

// Pure-table demo: the caller owns the fetch, so this is where query shaping shows.
//
// Includes resolve breadth-first — every navigation at the same depth is fetched in ONE
// provider call — so this whole tree costs three requests no matter how many programs
// come back:
//
//   1. Programs
//   2. Customers + OwnedProjects   <- one round trip, though they are different shapes:
//                                     a scalar lookup and an inverse collection
//   3. Tags
//
// Depth is what costs, not breadth. Adding another sibling include here would ride along
// in request 2 for free; the .thenInclude is what buys request 3.
export const ProgramsSection: React.FC<{ ctx: ProjectDashboardContext }> = ({
  ctx,
}) => {
  const ui = useSpeelUI();
  const [programs, setPrograms] = React.useState<readonly Programs[]>([]);
  const load = React.useCallback(async (): Promise<void> => {
    setPrograms(
      await ctx.programs
        .include((p) => p.Customer)
        .include((p) => p.OwnedProjects)
        .thenInclude((pr) => (pr as Project).Tags)
        .toArrayAsync(),
    );
  }, [ctx]);
  React.useEffect(() => {
    void load();
  }, [load]);

  return (
    <div style={{ marginTop: 24 }}>
      <h3>Programs — pure SpeelTable (caller owns the data)</h3>
      <div style={{ marginBottom: 8 }}>
        <ui.Button text="Refresh" onClick={() => void load()} />
      </div>
      <SpeelTable
        of={Programs}
        items={programs}
        columns={(p) => [
          p.Title,
          p.Customer,
          {
            key: "projects",
            header: "Projects",
            align: "end", // a count lines up on its last digit
            render: (r) => r.OwnedProjects?.length ?? 0,
            sortValue: (r) => r.OwnedProjects?.length ?? 0,
          },
          {
            key: "tags",
            header: "Tags in play",
            render: (r) => tagsInPlay(r).join(", ") || "—",
            sortValue: (r) => tagsInPlay(r).join(", "),
          },
        ]}
        emptyMessage="No programs."
      />
    </div>
  );
};
