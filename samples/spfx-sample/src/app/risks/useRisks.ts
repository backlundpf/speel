import * as React from "react";
import { or, type DbContext } from "@speel/core";
import { useOverlays, useSpeelContext } from "@speel/react";
import { Risk } from "../../entities/Risk";
import { Mitigation } from "../../entities/Mitigation";
import { IDS_PER_QUERY } from "../projects/deleteProject";
import { isOpenProject } from "../projects/openProjects";
import { errMsg } from "../shared/errors";
import { byRating } from "./rating";

export interface RiskRows {
  /** Highest rated first; null until the first load lands. */
  rows: Risk[] | null;
  /** A risk's mitigations, as loaded with the rows. */
  mitigationsOf: (r: Risk) => readonly Mitigation[];
  /** Re-reads; the old rows stay on screen until the new ones land. */
  reload: () => Promise<void>;
  /** The last load failed: what is shown (perhaps nothing) is not the list. */
  failed: boolean;
}

const NONE: readonly Mitigation[] = [];

/**
 * Loads risks with their owners (an `include`, as the app loads every person it shows) and
 * mitigations. With a project: all of that project's
 * risks. Without: the register's rows — open risks on open projects. A project's status is
 * only reachable through the lookup, which SharePoint cannot filter on, so open risks come
 * back with their projects (an `include`, read in chunks) and the project rule applies here.
 * Mitigations are read in chunks of risk ids, as a project delete reads its children.
 */
export async function loadRisksAsync(
  db: DbContext,
  projectId?: number,
): Promise<{ risks: Risk[]; mitigations: Map<number, Mitigation[]> }> {
  const base = db.set(Risk);
  const risks =
    projectId !== undefined
      ? await base
          .where((r) => r.ProjectId.eq(projectId))
          .include((r) => r.Owner)
          .toArrayAsync()
      : (
          await base
            // No value counts as open, as it does on the project's Risks tab: a risk added
            // outside the app may have none (the column has no default).
            .where((r) => or(r.IsOpen.isTrue(), r.IsOpen.isNull()))
            .include((r) => r.Owner)
            .include((r) => r.Project)
            .toArrayAsync()
        ).filter((r) => isOpenProject(r.Project?.Status));
  const ids = risks.map((r) => r.Id).filter((id): id is number => !!id);
  const mitigations = new Map<number, Mitigation[]>();
  for (let i = 0; i < ids.length; i += IDS_PER_QUERY) {
    const chunk = ids.slice(i, i + IDS_PER_QUERY);
    for (const m of await db
      .set(Mitigation)
      .where((x) => x.RiskId.in(chunk))
      .toArrayAsync()) {
      if (m.RiskId === null || m.RiskId === undefined) continue;
      const list = mitigations.get(m.RiskId) ?? [];
      list.push(m);
      mitigations.set(m.RiskId, list);
    }
  }
  return { risks: [...risks].sort(byRating), mitigations };
}

/** `loadRisksAsync` as component state. A failed load toasts and keeps what was shown. */
export function useRisks(projectId?: number): RiskRows {
  const db = useSpeelContext();
  const { toast } = useOverlays();
  const [state, setState] = React.useState<{
    risks: Risk[];
    mitigations: Map<number, Mitigation[]>;
  } | null>(null);
  const [failed, setFailed] = React.useState(false);
  const alive = React.useRef(true);
  const latest = React.useRef(0);
  React.useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const reload = React.useCallback(async (): Promise<void> => {
    const run = ++latest.current;
    try {
      const next = await loadRisksAsync(db, projectId);
      // A slower, older load never overwrites a newer one.
      if (alive.current && run === latest.current) {
        setState(next);
        setFailed(false);
      }
    } catch (e) {
      if (alive.current && run === latest.current) {
        toast.error(errMsg(e), { title: "Could not load risks" });
        setState((s) => s ?? { risks: [], mitigations: new Map() });
        setFailed(true);
      }
    }
  }, [db, projectId]);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  const mitigationsOf = React.useCallback(
    (r: Risk) => (r.Id ? state?.mitigations.get(r.Id) : undefined) ?? NONE,
    [state],
  );
  return { rows: state?.risks ?? null, mitigationsOf, reload, failed };
}
