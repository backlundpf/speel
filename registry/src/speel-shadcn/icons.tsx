import {
  ChevronsDownUp,
  CircleCheck,
  ChevronsUpDown,
  Ellipsis,
  Eye,
  FileSpreadsheet,
  Filter,
  LayoutGrid,
  List,
  ListTree,
  Maximize2,
  Minimize2,
  PanelRight,
  Pencil,
  Plus,
  Printer,
  Trash2,
  Undo2,
  X,
  icons,
  type LucideIcon,
} from "lucide-react";

/**
 * IconButton name resolution. The high-level Speel components emit a small
 * fixed vocabulary of Fluent icon names (Cancel/View/Edit/Delete/Filter…);
 * map those, then fall back to lucide's own PascalCase names so consumers can
 * pass any lucide icon for custom row actions. Extend freely — you own this file.
 *
 * The `icons` catalog fallback defeats tree-shaking (every lucide icon lands in
 * the bundle). If that matters in your app, drop the fallback and extend the
 * static map instead.
 */
const FLUENT_TO_LUCIDE: Record<string, LucideIcon> = {
  Cancel: X,
  View: Eye,
  Edit: Pencil,
  Delete: Trash2,
  Filter: Filter,
  FullScreen: Maximize2,
  BackToWindow: Minimize2,
  // A grouped table's Collapse all / Expand all.
  CollapseContent: ChevronsDownUp,
  ExploreContent: ChevronsUpDown,
  // A table's Excel export and Print; an overflow ("More") menu's trigger.
  ExcelDocument: FileSpreadsheet,
  Print: Printer,
  More: Ellipsis,
  // Common Fluent names for add, group, layout and open actions.
  Add: Plus,
  GroupList: ListTree,
  GridViewMedium: LayoutGrid,
  BulletedList: List,
  OpenPane: PanelRight,
  // Complete and undo it (a risk's Close and Reopen).
  Completed: CircleCheck,
  Undo: Undo2,
};

export function iconFor(name: string): LucideIcon | undefined {
  return FLUENT_TO_LUCIDE[name] ?? icons[name as keyof typeof icons];
}
