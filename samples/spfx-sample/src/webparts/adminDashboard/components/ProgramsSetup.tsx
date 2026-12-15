import * as React from "react";
import { useOverlays, useSpeelContext, useSpeelUI } from "@speel/react";
import { Programs } from "../../../entities/Programs";
import type { ProjectDashboardContext } from "../../../speel/ProjectDashboardContext";
import { folderFor } from "../../../app/access/accessModel";

const errText = (e: unknown): string =>
  e instanceof Error ? e.message : String(e);

/**
 * The Admin page's Programs card: reference data, listed and added here. A customer's program
 * is created in that customer's folder, so the customer can read it on its projects; the
 * customer must be set up first (its folders are Customer access's to make). Needs a
 * `SpeelProvider` over the tracker's context.
 */
export function ProgramsSetup(): React.ReactElement {
  const ui = useSpeelUI();
  const db = useSpeelContext() as ProjectDashboardContext;
  const { showForm, toast } = useOverlays();
  const [rows, setRows] = React.useState<Programs[] | null>(null);
  const [error, setError] = React.useState("");

  const load = React.useCallback(async (): Promise<void> => {
    try {
      setRows(
        await db.programs
          .expand((p) => p.Customer)
          .orderBy((p) => p.Title, "asc")
          .toArrayAsync(),
      );
      setError("");
    } catch (e) {
      setError(`Could not load programs: ${errText(e)}`);
    }
  }, [db]);
  React.useEffect(() => {
    void load();
  }, [load]);

  const create = async (): Promise<void> => {
    const { action } = await showForm({
      surface: "modal",
      title: "New program",
      entity: new Programs(),
      mode: "create",
      // The customer, once chosen, is on the nav; fixup sets CustomerId only at save.
      folder: (p) => folderFor({ CustomerId: p.Customer?.Id ?? p.CustomerId }),
    });
    if (action === "submit") {
      toast.success("Program created");
      void load();
    }
  };

  return (
    <section aria-labelledby="programs-title" style={{ marginTop: 24 }}>
      <h3 id="programs-title">Programs</h3>
      <p>
        Programs group projects. A customer&apos;s program is that
        customer&apos;s to read, so set the customer up under Customer access
        first.
      </p>
      <ui.Button
        text="New program"
        iconName="Add"
        appearance="secondary"
        onClick={() => void create()}
      />
      {error ? (
        <p role="alert">{error}</p>
      ) : rows === null ? (
        <ui.Spinner label="Loading programs…" />
      ) : (
        <ul>
          {rows.map((p) => (
            <li key={p.Id}>
              {p.Title}
              {p.Customer?.Title ? ` (${p.Customer.Title})` : ""}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
