import { describe, it, expect } from "vitest";
import {
  CircleCheck,
  Ellipsis,
  FileSpreadsheet,
  LayoutGrid,
  List,
  ListTree,
  PanelRight,
  Plus,
  Printer,
  Undo2,
} from "lucide-react";
import { iconFor } from "../src/speel-shadcn/icons";

describe("iconFor", () => {
  // Fluent names that apps and the table pass to IconButton: unmapped, the button prints
  // the name instead of a glyph.
  it("maps the Fluent names for More, Excel export and Print", () => {
    expect(iconFor("More")).toBe(Ellipsis);
    expect(iconFor("ExcelDocument")).toBe(FileSpreadsheet);
    expect(iconFor("Print")).toBe(Printer);
  });

  it("maps the Fluent names for add, group, layout and open actions", () => {
    expect(iconFor("Add")).toBe(Plus);
    expect(iconFor("GroupList")).toBe(ListTree);
    expect(iconFor("GridViewMedium")).toBe(LayoutGrid);
    expect(iconFor("BulletedList")).toBe(List);
    expect(iconFor("OpenPane")).toBe(PanelRight);
  });

  it("maps the Fluent names for complete and undo actions", () => {
    expect(iconFor("Completed")).toBe(CircleCheck);
    expect(iconFor("Undo")).toBe(Undo2);
  });
});
