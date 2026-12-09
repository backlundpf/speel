import { describe, it, expect } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import type { FormMode, IBatchOperation } from "@speel/core";
import { DbContext, ModelBuilder } from "@speel/core";
import { SpeelProvider } from "../src/SpeelProvider.js";
import {
  useEntityForm,
  EntityFormProvider,
} from "../src/form/useEntityForm.js";
import { fakeAdapter } from "./fakeAdapter.js";
import { makeFakeProvider } from "./fakeProvider.js";

// A form's save goes through the shared context. When it fails, what the form staged there
// — an added draft, edits written onto a tracked row — must not stay behind for the next,
// unrelated save to send.

class Program {
  Id?: number;
  Title?: string;
}
class Task {
  Id?: number;
  Title?: string;
  Program?: Program | null;
  ProgramId?: number | null;
}
class Ctx extends DbContext {
  protected override onModelCreating(mb: ModelBuilder): void {
    mb.entity(Program, (b) => {
      b.toList("Programs");
      b.property((e) => e.Id).isNumber();
      b.property((e) => e.Title).isText();
    });
    mb.entity(Task, (b) => {
      b.toList("Tasks");
      b.property((e) => e.Id).isNumber();
      b.property((e) => e.Title)
        .isText()
        .hasDisplayName("Title");
      b.hasOne(Program, (e) => e.Program).withMany();
    });
  }
}

function setup() {
  const batchOps: IBatchOperation[] = [];
  const failing = { on: true };
  const base = makeFakeProvider(
    {
      Programs: [
        { ID: 1, Title: "Alpha" },
        { ID: 2, Title: "Beta" },
      ],
      Tasks: [{ ID: 7, Title: "Old", ProgramId: 1 }],
    },
    { batchOps },
  );
  const provider = {
    ...base,
    executeBatchAsync: (ops: readonly IBatchOperation[]) =>
      failing.on
        ? Promise.reject(new Error("Simulated network failure"))
        : base.executeBatchAsync(ops),
  };
  const ctx = new Ctx({ provider } as never);
  return { ctx, batchOps, failing };
}

function Harness({
  entity,
  mode,
  edit,
}: {
  entity: Task;
  mode: FormMode;
  edit: (setValue: (name: string, v: unknown) => void) => void;
}) {
  const ef = useEntityForm(entity, mode);
  return (
    <EntityFormProvider value={ef as never}>
      <button
        onClick={() => {
          edit((n, v) => ef.form.setFieldValue(n as never, v as never));
          void ef.submit();
        }}
      >
        go
      </button>
      {ef.submitError ? <span role="alert">{ef.submitError}</span> : null}
    </EntityFormProvider>
  );
}

const show = (ctx: Ctx, el: React.ReactElement) =>
  render(
    <SpeelProvider db={ctx as never} ui={fakeAdapter}>
      {el}
    </SpeelProvider>,
  );
const failedOnce = async () => {
  fireEvent.click(screen.getByText("go"));
  await screen.findByRole("alert");
};

describe("useEntityForm: a failed save leaves nothing staged", () => {
  it("restores a tracked row's columns and navigations, and a retry still saves the edit", async () => {
    const { ctx, failing } = setup();
    const [task] = await ctx.set(Task).toArrayAsync();
    const programs = await ctx.set(Program).toArrayAsync();
    const beta = programs.find((p) => p.Id === 2)!;
    show(
      ctx,
      <Harness
        entity={task!}
        mode="edit"
        edit={(set) => {
          set("Title", "Edited");
          set("Program", beta);
        }}
      />,
    );
    await waitFor(() => expect(task!.Program?.Id).toBe(1)); // the form loaded it

    await failedOnce();
    expect(task!.Title).toBe("Old");
    expect(task!.ProgramId).toBe(1);
    expect(task!.Program?.Id).toBe(1);
    expect(ctx.changeTracker.hasChanges()).toBe(false);

    failing.on = false;
    fireEvent.click(screen.getByText("go"));
    await waitFor(() => expect(task!.Title).toBe("Edited"));
    expect(task!.ProgramId).toBe(2);
    expect(ctx.changeTracker.hasChanges()).toBe(false);
  });

  it("lets go of a row the form attached, with its values as they were", async () => {
    const { ctx } = setup();
    const row = Object.assign(new Task(), { Id: 7, Title: "Old" });
    show(
      ctx,
      <Harness
        entity={row}
        mode="edit"
        edit={(set) => set("Title", "Edited")}
      />,
    );
    await failedOnce();
    expect(row.Title).toBe("Old");
    expect(ctx.changeTracker.entryFor(row)?.state ?? "Detached").toBe(
      "Detached",
    );
    expect(ctx.changeTracker.hasChanges()).toBe(false);
  });

  it("restores the tracked row behind an edited copy", async () => {
    const { ctx } = setup();
    const [loaded] = await ctx.set(Task).toArrayAsync();
    const copy = Object.assign(new Task(), loaded);
    show(
      ctx,
      <Harness
        entity={copy}
        mode="edit"
        edit={(set) => set("Title", "Edited")}
      />,
    );
    await failedOnce();
    expect(loaded!.Title).toBe("Old");
    expect(ctx.changeTracker.hasChanges()).toBe(false);
  });

  it("drops a draft it added, and a retry adds it once", async () => {
    const { ctx, batchOps, failing } = setup();
    const draft = new Task();
    show(
      ctx,
      <Harness
        entity={draft}
        mode="create"
        edit={(set) => set("Title", "New")}
      />,
    );
    await failedOnce();
    expect(ctx.changeTracker.hasChanges()).toBe(false);

    failing.on = false;
    fireEvent.click(screen.getByText("go"));
    await waitFor(() => expect(draft.Id).toBeDefined());
    expect(batchOps.filter((op) => op.kind === "insert")).toHaveLength(1);
  });

  it("keeps a draft the caller added: that one is the caller's to drop", async () => {
    const { ctx } = setup();
    const draft = new Task();
    ctx.set(Task).add(draft);
    show(
      ctx,
      <Harness
        entity={draft}
        mode="create"
        edit={(set) => set("Title", "New")}
      />,
    );
    await failedOnce();
    expect(ctx.changeTracker.entryFor(draft)?.state).toBe("Added");
  });
});
