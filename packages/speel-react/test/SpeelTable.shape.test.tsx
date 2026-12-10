import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createRef } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { DbContext, ModelBuilder } from "@speel/core";
import { SpeelProvider } from "../src/SpeelProvider.js";
import { SpeelTable, type SpeelTableHandle } from "../src/table/SpeelTable.js";
import { fakeAdapter } from "./fakeAdapter.js";
import { makeFakeProvider } from "./fakeProvider.js";

// A JSON shape as a table's `of`: rows that live inside a column (a frozen report section),
// with no key of their own. This package's vitest has no decorator transform, so the model
// is built fluently; the shape is referenced from an entity's Json column so the model builds.
class Row {
  Title?: string;
  Score?: number;
  Due?: Date;
}
class Holder {
  Id?: number;
  Rows?: Row[];
}
class SCtx extends DbContext {
  protected override onModelCreating(mb: ModelBuilder): void {
    mb.shape(Row, (b) => {
      b.property((e) => e.Title)
        .isText()
        .hasDisplayName("Title");
      b.property((e) => e.Score)
        .isNumber()
        .hasDisplayName("Score");
      b.property((e) => e.Due)
        .isDateTime()
        .asDateOnly()
        .hasDisplayName("Due");
    });
    mb.entity(Holder, (b) => {
      b.toList("Holders");
      b.property((e) => e.Id).isNumber();
      b.property((e) => e.Rows).isMultiJson({ of: () => Row });
    });
  }
}
function wrap(node: JSX.Element) {
  const ctx = new SCtx({
    provider: makeFakeProvider({ Holders: [] }),
  } as never);
  return render(
    <SpeelProvider db={ctx as never} ui={fakeAdapter}>
      {node}
    </SpeelProvider>,
  );
}
const rows = [
  Object.assign(new Row(), {
    Title: "Beta",
    Score: 9,
    Due: new Date(2026, 10, 20),
  }),
  Object.assign(new Row(), {
    Title: "Alpha",
    Score: 2,
    Due: new Date(2026, 10, 5),
  }),
];
const firstCells = (): (string | null)[] =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((tr) => tr.querySelector("td")!.textContent);

let capturedText = "";
const RealBlob = globalThis.Blob;
class CapturingBlob extends RealBlob {
  constructor(parts: BlobPart[], options?: BlobPropertyBag) {
    super(parts, options);
    capturedText = parts.map(String).join("");
  }
}
beforeEach(() => {
  capturedText = "";
  globalThis.Blob = CapturingBlob as typeof Blob;
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: () => "blob:fake",
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: () => undefined,
  });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
    () => undefined,
  );
});
afterEach(() => {
  globalThis.Blob = RealBlob;
  vi.restoreAllMocks();
});

describe("SpeelTable over a JSON shape", () => {
  it("renders the rows with their cell text", () => {
    wrap(<SpeelTable of={Row} items={rows} />);
    expect(screen.getByText("Beta")).toBeInTheDocument();
    expect(screen.getByText("Alpha")).toBeInTheDocument();
    expect(firstCells()).toEqual(["Beta", "Alpha"]);
  });

  it("sorts by a header click", () => {
    wrap(<SpeelTable of={Row} items={rows} columns={["Score", "Title"]} />);
    fireEvent.click(screen.getByRole("button", { name: "Score" }));
    expect(firstCells()).toEqual(["2", "9"]);
  });

  it("keys rows by getRowKey when given", () => {
    wrap(
      <SpeelTable
        of={Row}
        items={rows}
        columns={["Score", "Title"]}
        getRowKey={(r) => r.Title!}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Score" }));
    expect(firstCells()).toEqual(["2", "9"]);
  });

  it("exports every row through the handle", () => {
    const ref = createRef<SpeelTableHandle>();
    wrap(
      <SpeelTable
        ref={ref}
        of={Row}
        items={rows}
        columns={["Title", "Score"]}
      />,
    );
    ref.current!.exportCsv();
    const lines = capturedText.replace("﻿", "").trimEnd().split("\r\n");
    expect(lines).toEqual(["Title,Score", "Beta,9", "Alpha,2"]);
  });
});
