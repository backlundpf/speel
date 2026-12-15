import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import {
  DbContext,
  ModelBuilder,
  SpeelDocument,
  type IBatchOperation,
  type IFileUploadRequest,
} from "@speel/core";
import { SpeelProvider } from "../src/SpeelProvider.js";
import { SpeelForm } from "../src/form/SpeelForm.js";
import { SurfaceManager } from "../src/surface/SurfaceManager.js";
import { useSurfaces } from "../src/surface/useSurfaces.js";
import type { FormRequest } from "../src/surface/SurfaceManager.js";
import { fakeAdapter } from "./fakeAdapter.js";
import { makeFakeProvider } from "./fakeProvider.js";

class Ticket {
  Id?: number;
  Title?: string;
  Kind?: string;
}
class Artifact extends SpeelDocument {
  Title: string | null = null;
}
class Ctx extends DbContext {
  protected override onModelCreating(mb: ModelBuilder): void {
    mb.entity(Ticket, (b) => {
      b.toList("Tickets");
      b.property((e) => e.Id).isNumber();
      b.property((e) => e.Title)
        .isText()
        .hasDisplayName("Title");
      b.property((e) => e.Kind)
        .isText()
        .hasDisplayName("Kind");
    });
    mb.entity(Artifact, (b) => {
      b.toList("Artifacts");
      b.property((e) => e.Title)
        .isText()
        .hasDisplayName("Title");
      // SpeelEntity declares FileDirRef hidden and system-owned: surfacing it as
      // the create-mode Folder input takes both refinements.
      b.property((e) => e.FileDirRef)
        .isText()
        .hasDisplayName("Folder")
        .isVisible()
        .isReadOnly(false);
    });
  }
}

function insertOf(ops: IBatchOperation[]) {
  const op = ops[0]!;
  if (op.kind !== "insert") throw new Error(`expected insert, got ${op.kind}`);
  return op;
}

function Opener({ req }: { req: () => FormRequest<never> }) {
  const { showForm, showDocumentForm } = useSurfaces();
  return (
    <>
      <button onClick={() => void showForm(req())}>open</button>
      <button onClick={() => void showDocumentForm(req() as never)}>
        open doc
      </button>
    </>
  );
}

function mountSurface(req: () => FormRequest<never>) {
  const batchOps: IBatchOperation[] = [];
  const uploads: { folderUrl: string | null; request: IFileUploadRequest }[] =
    [];
  const ctx = new Ctx({
    provider: makeFakeProvider(
      { Tickets: [], Artifacts: [] },
      { batchOps, uploads },
    ),
  } as never);
  render(
    <SpeelProvider db={ctx as never} ui={fakeAdapter}>
      <SurfaceManager>
        <Opener req={req} />
      </SurfaceManager>
    </SpeelProvider>,
  );
  return { batchOps, uploads };
}

describe("create forms place the new item in a folder", () => {
  it("showForm({ folder }) inserts into that folder", async () => {
    const { batchOps } = mountSurface(
      () =>
        ({
          entity: new Ticket(),
          mode: "create",
          folder: "c-1",
        }) as never,
    );
    fireEvent.click(screen.getByRole("button", { name: "open" }));
    fireEvent.change(screen.getByLabelText(/Title/), {
      target: { value: "A" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(batchOps).toHaveLength(1));
    expect(insertOf(batchOps).folderServerRelativeUrl).toBe(
      "/sites/dev/Tickets/c-1",
    );
  });

  it("a folder function sees the entity with the typed values applied", async () => {
    const seen = vi.fn();
    const { batchOps } = mountSurface(
      () =>
        ({
          entity: new Ticket(),
          mode: "create",
          folder: (e: Ticket) => {
            seen(e.Kind);
            return e.Kind === "A" ? "a" : undefined;
          },
        }) as never,
    );
    fireEvent.click(screen.getByRole("button", { name: "open" }));
    fireEvent.change(screen.getByLabelText(/Kind/), {
      target: { value: "A" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(batchOps).toHaveLength(1));
    expect(seen).toHaveBeenCalledWith("A");
    expect(seen).not.toHaveBeenCalledWith(undefined);
    expect(insertOf(batchOps).folderServerRelativeUrl).toBe(
      "/sites/dev/Tickets/a",
    );
  });

  it("a function returning undefined adds at the root", async () => {
    const { batchOps } = mountSurface(
      () =>
        ({
          entity: new Ticket(),
          mode: "create",
          folder: () => undefined,
        }) as never,
    );
    fireEvent.click(screen.getByRole("button", { name: "open" }));
    fireEvent.change(screen.getByLabelText(/Title/), {
      target: { value: "Root" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(batchOps).toHaveLength(1));
    expect(insertOf(batchOps).folderServerRelativeUrl).toBeNull();
  });

  it("a document form's Folder input nests below the base", async () => {
    const { uploads } = mountSurface(
      () =>
        ({
          entity: new Artifact(),
          mode: "create",
          folder: "c-1",
        }) as never,
    );
    fireEvent.click(screen.getByRole("button", { name: "open doc" }));
    fireEvent.change(screen.getByLabelText(/Title/), {
      target: { value: "Spec" },
    });
    fireEvent.change(screen.getByLabelText(/Folder/), {
      target: { value: "Specs/2026" },
    });
    fireEvent.change(screen.getByLabelText(/^File/), {
      target: { files: [new File(["x"], "spec.pdf")] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(uploads).toHaveLength(1));
    expect(uploads[0]!.folderUrl).toBe("/sites/dev/Artifacts/c-1/Specs/2026");
  });

  it("a Folder input that climbs out of the base is a field error, and nothing saves", async () => {
    const { uploads, batchOps } = mountSurface(
      () =>
        ({
          entity: new Artifact(),
          mode: "create",
          folder: "c-1",
        }) as never,
    );
    fireEvent.click(screen.getByRole("button", { name: "open doc" }));
    fireEvent.change(screen.getByLabelText(/Title/), {
      target: { value: "Spec" },
    });
    fireEvent.change(screen.getByLabelText(/Folder/), {
      target: { value: "../x" },
    });
    fireEvent.change(screen.getByLabelText(/^File/), {
      target: { files: [new File(["x"], "spec.pdf")] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(screen.getByText(/Choose a folder inside/)).toBeInTheDocument(),
    );
    expect(uploads).toHaveLength(0);
    expect(batchOps).toHaveLength(0);
  });

  it("edit mode ignores folder: an update, no placement", async () => {
    const batchOps: IBatchOperation[] = [];
    const ctx = new Ctx({
      provider: makeFakeProvider(
        { Tickets: [{ Id: 4, Title: "Old" }], Artifacts: [] },
        { batchOps },
      ),
    } as never);
    const row = await ctx.set(Ticket).findAsync(4);
    render(
      <SpeelProvider db={ctx as never} ui={fakeAdapter}>
        <SpeelForm entity={row!} mode="edit" folder="c-1" />
      </SpeelProvider>,
    );
    fireEvent.change(screen.getByLabelText(/Title/), {
      target: { value: "New" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(batchOps).toHaveLength(1));
    expect(batchOps[0]!.kind).toBe("update");
  });
});
