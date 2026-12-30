import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createRef } from "react";
import { act, render, screen, fireEvent } from "@testing-library/react";
import { DbContext, ModelBuilder } from "@speel/core";
import { unzipSync, strFromU8 } from "fflate";
import { SpeelProvider } from "../src/SpeelProvider.js";
import { SpeelTable, type SpeelTableHandle } from "../src/table/SpeelTable.js";
import { fakeAdapter } from "./fakeAdapter.js";
import { makeFakeProvider } from "./fakeProvider.js";

class Task {
  Id?: number;
  Title?: string;
  Status?: string;
  Amount?: number;
  Due?: Date;
  Complete?: boolean;
  Secret?: string;
}
class TCtx extends DbContext {
  protected override onModelCreating(mb: ModelBuilder): void {
    mb.entity(Task, (b) => {
      b.toList("Tasks");
      b.property((e) => e.Id).isNumber();
      b.property((e) => e.Title)
        .isText()
        .hasDisplayName("Title");
      b.property((e) => e.Status)
        .isChoice()
        .hasOptions(["Open", "Closed"])
        .hasDisplayName("Status");
      b.property((e) => e.Amount)
        .isCurrency()
        .hasCurrencyCode("USD");
      b.property((e) => e.Due)
        .isDateTime()
        .asDateOnly();
      b.property((e) => e.Complete).isBoolean();
      b.property((e) => e.Secret).isText();
    });
  }
}
function wrap(node: JSX.Element) {
  const ctx = new TCtx({ provider: makeFakeProvider({ Tasks: [] }) } as never);
  return render(
    <SpeelProvider db={ctx as never} ui={fakeAdapter}>
      {node}
    </SpeelProvider>,
  );
}
const many = Array.from({ length: 12 }, (_, i) =>
  Object.assign(new Task(), {
    Id: i + 1,
    Title: `T${i + 1}`,
    Status: i % 2 === 0 ? "Open" : "Closed",
  }),
);

// jsdom's Blob hides its parts and cannot download, so capture the bytes at construction
// and stub the anchor click — the same harness SpeelTable.export.test.tsx uses for CSV.
let capturedBytes: Uint8Array | undefined;
let capturedType = "";
let capturedCsv = "";
const RealBlob = globalThis.Blob;
class CapturingBlob extends RealBlob {
  constructor(parts: BlobPart[], options?: BlobPropertyBag) {
    super(parts, options);
    const first = parts[0];
    capturedBytes = first instanceof Uint8Array ? first : undefined;
    capturedType = options?.type ?? "";
    capturedCsv = typeof first === "string" ? first : "";
  }
}
globalThis.Blob = CapturingBlob as typeof Blob;

let written: { name: string } | undefined;
beforeEach(() => {
  capturedBytes = undefined;
  capturedType = "";
  capturedCsv = "";
  written = undefined;
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: () => "blob:fake",
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: () => undefined,
  });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    written = { name: this.download };
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const sheet = (): string =>
  strFromU8(unzipSync(capturedBytes!)["xl/worksheets/sheet1.xml"]!);
const rowCount = (): number => (sheet().match(/<row /g) ?? []).length;

describe("SpeelTable Excel export", () => {
  it("renders no Excel button unless asked", () => {
    wrap(<SpeelTable of={Task} items={many} exportCsv />);
    expect(screen.queryByRole("button", { name: "Export Excel" })).toBeNull();
  });

  it("exports every matched row with the Excel icon on the button", () => {
    wrap(
      <SpeelTable
        of={Task}
        items={many}
        pageSize={5}
        exportXlsx
        columns={[{ key: "Title" }]}
      />,
    );
    const button = screen.getByRole("button", { name: "Export Excel" });
    expect(button.getAttribute("data-icon")).toBe("ExcelDocument");
    fireEvent.click(button);
    expect(rowCount()).toBe(13); // header + 12, not the 5-row page
    expect(capturedType).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    expect(written?.name).toMatch(/^Task-\d{4}-\d{2}-\d{2}\.xlsx$/);
  });

  it("exports the filtered set and honours the prefix and sheet name", () => {
    wrap(
      <SpeelTable
        of={Task}
        items={many}
        exportXlsx={{ fileNamePrefix: "tasks", sheetName: "Open tasks" }}
        columns={[{ key: "Title" }, { key: "Status" }]}
        defaultTableState={{
          columns: [],
          filters: { Status: { kind: "select", selected: ["Open"] } },
        }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Export Excel" }));
    expect(rowCount()).toBe(7);
    expect(written?.name).toMatch(/^tasks-/);
    expect(strFromU8(unzipSync(capturedBytes!)["xl/workbook.xml"]!)).toContain(
      '<sheet name="Open tasks"',
    );
  });

  it("is reachable through the handle", () => {
    const ref = createRef<SpeelTableHandle>();
    wrap(
      <SpeelTable
        ref={ref}
        of={Task}
        items={many}
        exportXlsx
        columns={[{ key: "Title" }]}
      />,
    );
    ref.current!.exportXlsx();
    expect(rowCount()).toBe(13);
  });

  it("takes its file and sheet names from the handle, with no toolbar button", () => {
    const ref = createRef<SpeelTableHandle>();
    wrap(
      <SpeelTable
        ref={ref}
        of={Task}
        items={many}
        columns={[{ key: "Title" }]}
      />,
    );
    expect(screen.queryByRole("button", { name: "Export Excel" })).toBeNull();
    ref.current!.exportXlsx({
      fileNamePrefix: "tasks",
      sheetName: "Open tasks",
    });
    expect(written?.name).toMatch(/^tasks-/);
    expect(strFromU8(unzipSync(capturedBytes!)["xl/workbook.xml"]!)).toContain(
      '<sheet name="Open tasks"',
    );
  });

  it("sits beside CSV and Print when all three are on", () => {
    wrap(<SpeelTable of={Task} items={many} exportCsv exportXlsx print />);
    expect(screen.getByRole("button", { name: "Export CSV" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Export Excel" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Print" })).toBeTruthy();
  });

  it("exports typed workbook cells while keeping formatted text and masks elsewhere", () => {
    vi.useFakeTimers();
    const date = new Date(2026, 9, 20);
    const reportRows = [
      Object.assign(new Task(), {
        Id: 1,
        Amount: 1234.5,
        Due: date,
        Complete: true,
        Secret: "PRIVATE-A1",
      }),
      Object.assign(new Task(), {
        Id: 2,
        Amount: 0,
        Complete: false,
        Secret: "PRIVATE-B2",
      }),
    ];
    const amount = vi.fn((row: Task) => row.Amount);
    const amountOptions = { header: "Amount", xlsxValue: amount };
    const dueOptions = {
      header: "Due",
      xlsxValue: (row: Task) => row.Due ?? null,
    };
    const completeOptions = {
      header: "Complete",
      xlsxValue: (row: Task) => row.Complete,
    };
    const referenceColumn = {
      key: "Reference",
      render: () => "Reference pending",
      xlsxValue: (row: Task) => (row.Id === 1 ? "0012" : "=2+3"),
    };
    const ignored = vi.fn(() => 7);
    const legacyColumn = {
      key: "Legacy",
      render: () => "Legacy label",
      exportValue: (row: Task) => (row.Id === 1 ? false : null),
      xlsxValue: ignored,
    };
    const blankColumn = {
      key: "Optional",
      render: () => "Display only",
      xlsxValue: (row: Task) => (row.Id === 1 ? null : undefined),
    };
    const printWrite = vi.fn();
    vi.spyOn(window, "open").mockReturnValue({
      document: { write: printWrite, close: vi.fn() },
      addEventListener: vi.fn(),
      focus: vi.fn(),
      print: vi.fn(),
    } as unknown as Window);

    wrap(
      <SpeelTable
        of={Task}
        items={reportRows}
        exportCsv
        exportXlsx={{ sheetName: "Synthetic report" }}
        print
        search
        columns={(p) => [
          p.Amount.with(amountOptions),
          p.Due.with(dueOptions),
          p.Complete.with(completeOptions),
          p.Secret.with({ render: () => "Masked" }),
          referenceColumn,
          legacyColumn,
          blankColumn,
        ]}
      />,
    );
    const amountLabel = new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: "USD",
    }).format(1234.5);
    const dateLabel = date.toLocaleDateString();
    expect(screen.getByRole("cell", { name: amountLabel })).toHaveAttribute(
      "data-cell-title",
      amountLabel,
    );
    expect(screen.getByRole("cell", { name: dateLabel })).toHaveAttribute(
      "data-cell-title",
      dateLabel,
    );

    fireEvent.click(screen.getByRole("button", { name: "Export CSV" }));
    expect(capturedCsv).toContain(amountLabel);
    expect(capturedCsv).toContain(dateLabel);
    expect(capturedCsv).toContain(
      "Yes,Masked,Reference pending,No,Display only",
    );
    expect(capturedCsv).not.toContain("PRIVATE-");
    fireEvent.click(screen.getByRole("button", { name: "Print" }));
    expect(printWrite.mock.calls[0]?.[0]).toContain(`<td>${amountLabel}</td>`);
    expect(printWrite.mock.calls[0]?.[0]).toContain(`<td>${dateLabel}</td>`);
    expect(printWrite.mock.calls[0]?.[0]).toContain("<td>Masked</td>");
    expect(printWrite.mock.calls[0]?.[0]).not.toContain("PRIVATE-");
    expect(amount).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Export Excel" }));
    const xml = sheet();
    expect(xml).toContain('<c r="A2"><v>1234.5</v></c>');
    expect(xml).toContain('<c r="A3"><v>0</v></c>');
    expect(xml).toContain('<c r="B2" s="2"><v>46315</v></c>');
    expect(xml).not.toContain('r="B3"');
    expect(xml).toContain('<c r="C2" t="b"><v>1</v></c>');
    expect(xml).toContain('<c r="C3" t="b"><v>0</v></c>');
    expect(xml).toContain(
      '<c r="D2" t="inlineStr"><is><t xml:space="preserve">Masked</t>',
    );
    expect(xml).toContain(
      '<c r="E2" t="inlineStr"><is><t xml:space="preserve">0012</t>',
    );
    expect(xml).toContain(
      '<c r="E3" t="inlineStr"><is><t xml:space="preserve">=2+3</t>',
    );
    expect(xml).toContain(
      '<c r="F2" t="inlineStr"><is><t xml:space="preserve">No</t>',
    );
    expect(xml).not.toContain('r="F3"');
    expect(xml).not.toContain('r="G2"');
    expect(xml).not.toContain('r="G3"');
    expect(xml).not.toContain("PRIVATE-");
    expect(ignored).not.toHaveBeenCalled();
    expect(amount).toHaveBeenCalledTimes(2);

    fireEvent.change(screen.getByRole("searchbox", { name: "Search" }), {
      target: { value: dateLabel },
    });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.getAllByRole("row")).toHaveLength(2); // header + matching row
    expect(screen.getByRole("cell", { name: dateLabel })).toBeInTheDocument();
    expect(amount).toHaveBeenCalledTimes(2);
  });

  it("xlsx omits an export:false column", () => {
    wrap(
      <SpeelTable
        of={Task}
        items={many}
        exportXlsx
        columns={[{ key: "Title" }, { key: "Status", export: false }]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Export Excel" }));
    expect(sheet()).toContain("Title");
    expect(sheet()).not.toContain("Status");
  });
});
