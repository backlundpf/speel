import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";
import type { IEntity, EntityType } from "@speel/core";
import { useSpeelContext, useSpeelUI, useFiscalYearStart } from "../context.js";
import {
  resolveColumns,
  type ColumnSpec,
  type ColumnDescriptor,
  type ColumnRef,
  type ColumnRefs,
} from "./columns.js";
import type {
  TableColumn,
  TableGroupNode,
  RowIntent,
  TableLength,
} from "../adapter/SpeelUIAdapter.js";
import {
  defaultGroupHeader,
  groupPathLabel,
  resolveGroupLevels,
  type GroupNode,
  type GroupSpec,
} from "./grouping.js";
import { anyVisibleExpanded, useGroupCollapse } from "./useGroupCollapse.js";
import { FilterBar, type FilterState } from "./filter/FilterBar.js";
import { isActiveCriteria } from "./filter/match.js";
import { FilterControl } from "./filter/controls.js";
import {
  useTableState,
  type FilterOrigin,
  type TableState,
} from "./useTableState.js";
import { TableFooter } from "./TableFooter.js";
import { TableToolbar } from "./TableToolbar.js";
import { TableSearch } from "./TableSearch.js";
import { buildCsv, csvFileName, downloadCsv } from "./csv.js";
import { buildXlsx, downloadXlsx, xlsxFileName } from "./xlsx.js";
import { buildPrintHtml } from "./print.js";
import {
  arrangeColumns,
  visibleColumns,
  type ColumnState,
} from "./columnState.js";
import { ColumnChooser } from "./ColumnChooser.js";
import { cellText } from "./cellText.js";
import {
  ColumnChooserContext,
  type ColumnChooserAccess,
} from "./chooserContext.js";

/** Same length and the same row instance at every index. */
function sameRows<T>(a: readonly T[], b: readonly T[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** A row action's key: a built-in's name, or a custom action's `RowAction.key`. */
export type RowActionKey = "view" | "edit" | "delete" | (string & {});

/** A custom per-row action rendered in the actions column after the built-ins. */
export interface RowAction<T> {
  key: string;
  /** Skin icon name (Fluent icon name in the v8 skin). */
  iconName: string;
  /** Tooltip + accessible name (icon-only button). */
  title: string;
  onClick: (row: T) => void;
}

// `object`, not `IEntity`: a JSON shape (no `Id`) is a valid `of` too.
export interface SpeelTableProps<T extends object = IEntity> {
  /** The entity — or JSON shape — the rows are. */
  of: new () => T;
  items: readonly T[];
  columns?:
    | ColumnSpec<T>[]
    | ((p: ColumnRefs<T>) => (ColumnDescriptor<T> | ColumnRef<T>)[]);
  /** Bounds on the table's width — px or a percentage of its container, as in CSS. With none,
   *  the table is exactly as wide as its columns; `minWidth: "100%"` fills the container. */
  minWidth?: TableLength;
  width?: TableLength;
  maxWidth?: TableLength;
  rowActions?: {
    onView?: (row: T) => void;
    onEdit?: (row: T) => void;
    onDelete?: (row: T) => void;
    custom?: RowAction<T>[];
    /** Whether an action is offered on a row (item permissions, the row's status).
     *  Unset: every action on every row. A hidden action leaves its slot empty, so the
     *  remaining buttons line up down the column. */
    available?: (action: RowActionKey, row: T) => boolean;
    /** A row's button's accessible name ("Edit item 7"); its tooltip stays the title. */
    ariaLabel?: (action: RowActionKey, row: T) => string;
  };
  getRowKey?: (row: T) => string;
  emptyMessage?: string;
  /** `false` renders every row rather than only those in view — see TableProps.virtualize. */
  virtualize?: boolean;
  /** `"tab"`: Tab moves between editors in cells — see TableProps.cellNavigation. */
  cellNavigation?: "tab";
  sortable?: boolean;
  filterable?: boolean;
  /** Semantic row emphasis; the skin picks the colours so they stay consistent per skin. */
  rowIntent?: (row: T) => RowIntent | undefined;
  /** Raw class name for app-supplied CSS (an SPFx SCSS module class, a Tailwind class). */
  rowClassName?: (row: T) => string | undefined;
  /** Rows per page. Omitted renders every row. */
  pageSize?: number;
  /** Choices in the pager's size picker; `pageSize` is merged in when absent. */
  pageSizeOptions?: number[];
  /** Adds an Export CSV button to the toolbar. `true` names files after the entity. */
  exportCsv?: boolean | ExportCsvOptions;
  /** Adds an Excel (.xlsx) download of the same rows and columns CSV exports — typed cells,
   *  bold header. `sheetName` defaults to the entity's name. */
  exportXlsx?: boolean | ExportXlsxOptions;
  /** Adds a Print button to the toolbar. `true` titles the report after the entity. */
  print?: boolean | PrintOptions;
  /** Extra toolbar content, rendered before the Export button. */
  toolbar?: ReactNode;
  /** Adds a universal search box to the toolbar. It matches every visible column's text —
   *  what export and print read, plus any `export: false` column — and every
   *  whitespace-separated term must appear in a row.
   *  The text is part of `tableState`, so it rides the URL and views like a filter does. */
  search?: boolean | { placeholder?: string };
  /** The whole user-adjustable state — columns, sort, filters, paging — as one controlled
   *  value. The table reports every change through `onTableStateChange` and stays ignorant
   *  of where any of it is persisted. */
  tableState?: TableState;
  /** Seeds internal state when `tableState` is not supplied. */
  defaultTableState?: TableState;
  /** Fires on every change, in controlled and uncontrolled modes alike. */
  onTableStateChange?: (next: TableState) => void;
  /** Where a controlled `tableState`'s filters came from, so a key that names nothing fails
   *  as loudly as its author deserves. Spread in with `useTableViews().table`; hand-written
   *  state rarely needs it. */
  filterOrigins?: readonly FilterOrigin[];
  /** Adds a column chooser to the toolbar: visibility, order, and reset. */
  columnChooser?: boolean;
  /** What the page says this table is about — a drill-down, a URL-derived selection. Applied
   *  where the user is silent, marked in the filter bar, never persisted into a view.
   *  This is intent, NOT access control: a real constraint belongs in the query. */
  scope?: { filters?: FilterState };
  /** The rows the table currently matches — every page, after view, filters and search;
   *  the set CSV, Excel and print read. Fires on mount and whenever that set changes — its
   *  rows or their order — not merely when the array is rebuilt: same rows in the same
   *  order is no call, however `columns` or the callback were passed. */
  onMatchedRowsChange?: (rows: readonly T[]) => void;
  /** Groups the rows into nested, collapsible groups, outermost level first: a field name,
   *  a column ref (`p.Status`), or a descriptor with its own `by`, `header`, `collapsed` and
   *  `order`. Grouping takes precedence over `pageSize`: a grouped table is unpaged. */
  groupBy?: GroupSpec<T>[] | ((p: ColumnRefs<T>) => GroupSpec<T>[]);
}

const PAGING_OFF_WARNING =
  "SpeelTable: groupBy takes precedence over pageSize; paging is off while grouped.";

/** The CSV file's name: `<prefix>-<date>.csv`. */
export interface ExportCsvOptions {
  fileNamePrefix?: string;
}

/** The workbook's file name (`<prefix>-<date>.xlsx`) and its one sheet's name. */
export interface ExportXlsxOptions {
  fileNamePrefix?: string;
  sheetName?: string;
}

/** The printed report's title. */
export interface PrintOptions {
  title?: string;
}

export interface SpeelTableHandle {
  /** Downloads the current filtered-and-sorted rows — every one, not just the visible page.
   *  Options given here win over the `exportCsv` prop's, so a control of your own can name
   *  the file without the prop's toolbar button. */
  exportCsv: (options?: ExportCsvOptions) => void;
  /** The same rows and columns as `exportCsv`, as an .xlsx workbook. Options win over the
   *  `exportXlsx` prop's. */
  exportXlsx: (options?: ExportXlsxOptions) => void;
  /** Opens a print window for the same rows and columns the screen shows. Options win over
   *  the `print` prop's. */
  print: (options?: PrintOptions) => void;
  /** Expands every group, and every group that appears later in this session. */
  expandAllGroups: () => void;
  /** Collapses every group, and every group that appears later in this session. */
  collapseAllGroups: () => void;
}

function SpeelTableInner<T extends object>(
  props: SpeelTableProps<T>,
  ref: Ref<SpeelTableHandle>,
): JSX.Element {
  const {
    of,
    items,
    columns,
    minWidth,
    width,
    maxWidth,
    rowActions,
    getRowKey,
    emptyMessage,
    virtualize,
    cellNavigation,
    sortable = true,
    filterable = true,
    rowIntent,
    rowClassName,
    pageSize,
    pageSizeOptions,
    exportCsv,
    exportXlsx,
    // Renamed on the way in: `print` would shadow `window.print` inside this body.
    print: printProp,
    toolbar,
    search: searchProp,
    tableState,
    defaultTableState,
    onTableStateChange,
    filterOrigins,
    columnChooser,
    scope,
    onMatchedRowsChange,
    groupBy,
  } = props;
  const db = useSpeelContext();
  const ui = useSpeelUI();
  const fiscalStart = useFiscalYearStart();
  const et = db.model.findEntityType(of as never) as EntityType | undefined;
  if (!et)
    throw new Error(
      `SpeelTable: ${(of as { name?: string }).name ?? "entity"} is not a registered entity.`,
    );

  const resolved = useMemo(
    () =>
      resolveColumns<T>(
        et,
        columns as
          ColumnSpec<T>[] | ((p: ColumnRefs<T>) => unknown[]) | undefined,
      ),
    [et, columns],
  );

  // Resolved every render, so a changed key is validated the moment it arrives; a key that
  // names nothing throws, as developer-authored configuration should.
  const groupLevels =
    groupBy !== undefined
      ? resolveGroupLevels<T>(et, resolved, groupBy)
      : undefined;

  const {
    sort,
    onSortChange,
    effectiveFilters: filters,
    scopeKeys,
    setFilter,
    clearFilter,
    clearAllFilters,
    search,
    searchActive,
    setSearch,
    displayed,
    matched,
    columnState: activeColumnState,
    setColumnState,
    onColumnResize,
    sessionWidths,
    page,
    setPage,
    pageSize: activePageSize,
    setPageSize,
    pageCount,
    total,
    groups,
  } = useTableState<T>({
    items,
    et,
    columns: resolved,
    sortable,
    filterable,
    ...(pageSize !== undefined ? { pageSize } : {}),
    ...(tableState !== undefined ? { tableState } : {}),
    ...(defaultTableState !== undefined ? { defaultTableState } : {}),
    ...(onTableStateChange !== undefined ? { onTableStateChange } : {}),
    ...(filterOrigins !== undefined ? { filterOrigins } : {}),
    ...(scope?.filters !== undefined ? { scopeFilters: scope.filters } : {}),
    ...(groupLevels !== undefined ? { groupLevels } : {}),
  });
  const grouped = groups !== undefined;

  // Collapse state is the session's, keyed by group id — never TableState, never a view.
  const collapse = useGroupCollapse<T>();
  const collapsedById = new Map<string, boolean>();
  const isCollapsed = (g: GroupNode<T>): boolean => {
    const known = collapsedById.get(g.id);
    if (known !== undefined) return known;
    const c = collapse.isCollapsed(g, groupLevels![g.level]!);
    collapsedById.set(g.id, c);
    return c;
  };
  const toGroupNode = (g: GroupNode<T>): TableGroupNode => {
    const level = groupLevels![g.level]!;
    return {
      id: g.id,
      header: level.header ? level.header(g) : defaultGroupHeader(level, g),
      label: groupPathLabel(groupLevels!, g),
      count: g.count,
      level: g.level,
      startIndex: g.startIndex,
      collapsed: isCollapsed(g),
      ...(level.header ? { customHeader: true } : {}),
      ...(g.children.length > 0
        ? { children: g.children.map(toGroupNode) }
        : {}),
    };
  };
  const groupNodes = groups?.map(toGroupNode);
  const onToggleGroup = (id: string): void =>
    collapse.toggle(id, collapsedById.get(id) ?? false);
  const canCollapse =
    groups !== undefined && anyVisibleExpanded(groups, isCollapsed);

  // Grouping wins over paging. Said once per mount, where a developer will see it, since
  // the pager silently vanishing reads like a bug.
  const warnedPaging = useRef(false);
  const pagingOverridden = grouped && activePageSize !== undefined;
  useEffect(() => {
    if (!pagingOverridden || warnedPaging.current) return;
    warnedPaging.current = true;
    console.warn(PAGING_OFF_WARNING);
  }, [pagingOverridden]);

  // The charts-over-a-table pattern: whoever renders above this table wants the same rows
  // export sees. The ref keeps a fresh callback identity from re-firing the effect; only a
  // change in the matched set does.
  const onMatchedRef = useRef(onMatchedRowsChange);
  onMatchedRef.current = onMatchedRowsChange;
  // Content, not array identity: a fresh `columns` factory (the common way to pass
  // columns) rebuilds `matched` every render, and a consumer that lifts the rows into
  // state would otherwise re-render into a loop. Same rows in the same order = no call.
  const lastMatchedRef = useRef<readonly T[] | undefined>(undefined);
  useEffect(() => {
    const last = lastMatchedRef.current;
    if (last !== undefined && sameRows(last, matched)) return;
    lastMatchedRef.current = matched;
    onMatchedRef.current?.(matched);
  }, [matched]);

  // `useTableState` keeps the FULL resolved list: filter matching and sort lookup resolve a
  // column by key, and that must keep succeeding for a column the user has hidden — otherwise
  // hiding a filtered column would quietly widen the result set. Only the render path and
  // export consume the visible arrangement.
  const arranged = useMemo(
    () => arrangeColumns(resolved, activeColumnState),
    [resolved, activeColumnState],
  );
  // A live resize wins over any descriptor or view width, for this mount only.
  const visible = useMemo(
    () =>
      visibleColumns(arranged).map((c) =>
        sessionWidths[c.key] !== undefined
          ? { ...c, width: sessionWidths[c.key]! }
          : c,
      ),
    [arranged, sessionWidths],
  );

  const tableColumns: TableColumn[] = visible.map((c) => ({
    key: c.key,
    header: c.header,
    render: (row: unknown) => c.render(row as T),
    // `visibleColumns` has already layered any user resize over the descriptor width.
    ...(c.width !== undefined ? { width: c.width } : {}),
    ...(c.defaultWidth !== undefined ? { defaultWidth: c.defaultWidth } : {}),
    // A column the user has dragged stays where they let go; the others flex around it.
    ...(sessionWidths[c.key] !== undefined
      ? { grow: 0, shrink: 0 }
      : {
          ...(c.grow !== undefined ? { grow: c.grow } : {}),
          ...(c.shrink !== undefined ? { shrink: c.shrink } : {}),
        }),
    ...(c.minWidth !== undefined ? { minWidth: c.minWidth } : {}),
    ...(c.maxWidth !== undefined ? { maxWidth: c.maxWidth } : {}),
    ...(c.wrap ? { wrap: true } : {}),
    ...(c.align !== undefined ? { align: c.align } : {}),
    // The text export and search read — computed only when a skin asks, on hover.
    ...(c.cellTitle !== false
      ? { cellTitle: (row: unknown) => cellText(c, row as T) }
      : {}),
    ...(c.headerContent !== undefined
      ? { headerContent: c.headerContent }
      : {}),
    ...(sortable && c.sortable ? { sortable: true } : {}),
    ...(filterable && c.filter
      ? {
          headerFilter: {
            active:
              filters[c.key] !== undefined && isActiveCriteria(filters[c.key]!),
            content: (
              <FilterControl
                ui={ui}
                label={c.header}
                config={c.filter.config}
                {...(c.filter.fieldConfig !== undefined
                  ? { fieldConfig: c.filter.fieldConfig }
                  : {})}
                criteria={filters[c.key]}
                onChange={(crit) => setFilter(c.key, crit)}
                fiscalStart={fiscalStart}
              />
            ),
          },
        }
      : {}),
  }));

  const ra = rowActions ?? {};
  // Built-ins first, then custom ones, in one ordered list keyed for `available`.
  const actionList: RowAction<T>[] = [
    ...(ra.onView
      ? [{ key: "view", iconName: "View", title: "View", onClick: ra.onView }]
      : []),
    ...(ra.onEdit
      ? [{ key: "edit", iconName: "Edit", title: "Edit", onClick: ra.onEdit }]
      : []),
    ...(ra.onDelete
      ? [
          {
            key: "delete",
            iconName: "Delete",
            title: "Delete",
            onClick: ra.onDelete,
          },
        ]
      : []),
    ...(ra.custom ?? []),
  ];
  const actionCount = actionList.length;
  if (actionCount > 0) {
    tableColumns.push({
      key: "__actions",
      header: "",
      // As wide as the buttons it renders: 32px icon buttons, 4px apart. It neither grows
      // nor shrinks, so it stays that wide.
      defaultWidth: actionCount * 32 + (actionCount - 1) * 4,
      grow: 0,
      shrink: 0,
      render: (row: unknown) => (
        <div style={{ display: "flex", gap: 4 }}>
          {actionList.map((a) => {
            const r = row as T;
            const shown = ra.available ? ra.available(a.key, r) : true;
            const name =
              shown && ra.ariaLabel ? ra.ariaLabel(a.key, r) : undefined;
            return (
              // A fixed 32px slot per action: a hidden one leaves a gap, not a shift.
              <span
                key={a.key}
                data-row-action-slot=""
                style={{ display: "inline-flex", width: 32, flex: "0 0 32px" }}
              >
                {shown ? (
                  <ui.IconButton
                    iconName={a.iconName}
                    title={a.title}
                    {...(name !== undefined ? { ariaLabel: name } : {})}
                    onClick={() => a.onClick(r)}
                  />
                ) : null}
              </span>
            );
          })}
        </div>
      ),
    });
  }

  const sizeOptions =
    activePageSize === undefined
      ? []
      : Array.from(
          new Set([...(pageSizeOptions ?? [10, 25, 50, 100]), activePageSize]),
        ).sort((a, b) => a - b);

  // `visible` rather than `tableColumns`, so the actions column is excluded without filtering —
  // and export follows visibility, since export mirrors the screen.
  // A column can opt out of all three (`export: false`) while staying on screen.
  const exported = visible.filter((c) => c.export !== false);
  const runExport = (options?: ExportCsvOptions): void => {
    const prefix =
      options?.fileNamePrefix ??
      (typeof exportCsv === "object" ? exportCsv.fileNamePrefix : undefined) ??
      (of as { name?: string }).name ??
      "export";
    downloadCsv(csvFileName(prefix, new Date()), buildCsv(exported, matched));
  };

  const runExportXlsx = (options?: ExportXlsxOptions): void => {
    const opts = typeof exportXlsx === "object" ? exportXlsx : undefined;
    const entityName = (of as { name?: string }).name;
    const prefix =
      options?.fileNamePrefix ?? opts?.fileNamePrefix ?? entityName ?? "export";
    const sheetName =
      options?.sheetName ?? opts?.sheetName ?? entityName ?? "Sheet1";
    downloadXlsx(
      xlsxFileName(prefix, new Date()),
      buildXlsx(exported, matched, sheetName),
    );
  };

  const runPrint = (options?: PrintOptions): void => {
    const title =
      options?.title ??
      (typeof printProp === "object" ? printProp.title : undefined) ??
      (of as { name?: string }).name ??
      "Print";
    const w = window.open("", "_blank");
    if (!w) return; // popup blocked — a silent no-op, no toast plumbing this cycle
    w.document.write(buildPrintHtml(title, exported, matched, new Date()));
    w.document.close();
    w.addEventListener("afterprint", () => w.close());
    w.focus();
    w.print();
  };
  useImperativeHandle(ref, () => ({
    exportCsv: runExport,
    exportXlsx: runExportXlsx,
    print: runPrint,
    expandAllGroups: () => collapse.setAll(false),
    collapseAllGroups: () => collapse.setAll(true),
  }));

  // A shape (rows that live inside a column) has no key of its own: its rows key by
  // `getRowKey`, else by position.
  const keyName = et.isEmbedded ? undefined : et.key.propertyName;
  const rowKey = getRowKey
    ? (row: unknown): string => getRowKey(row as T)
    : (row: unknown, i: number): string =>
        String(
          (keyName !== undefined
            ? (row as Record<string, unknown>)[keyName]
            : undefined) ?? i,
        );

  // A view picker in the toolbar slot adopts the chooser into its own menu; the standalone
  // button stays for tables that enable the chooser without a picker.
  const [chooserAdopters, setChooserAdopters] = useState(0);
  const adoptChooser = useCallback((): (() => void) => {
    setChooserAdopters((n) => n + 1);
    return () => setChooserAdopters((n) => n - 1);
  }, []);
  const chooserAccess = useMemo<ColumnChooserAccess | undefined>(
    () =>
      columnChooser
        ? { arranged, onChange: setColumnState, adopt: adoptChooser }
        : undefined,
    [columnChooser, arranged, setColumnState, adoptChooser],
  );

  const hasActiveFilters = Object.keys(filters).some(
    (k) => filters[k] !== undefined && isActiveCriteria(filters[k]!),
  );
  // A table with nothing in it at all shows its empty message alone: no search box to
  // search nothing with, no "0 items". Search text keeps the box (and the count), so the
  // user can see and undo it. An active filter keeps only its chip: clearing it can reveal
  // nothing, but the view's filter stays visible and clearable.
  // The box stays while it has focus: clearing the search of a table that has since emptied
  // must not pull the focused box out from under the user. Moving on drops it.
  const [searchFocused, setSearchFocused] = useState(false);
  const bare =
    items.length === 0 && search === "" && !(searchProp && searchFocused);

  const body = (
    <div>
      <TableToolbar
        ui={ui}
        // Wrapped: a click's event must not arrive as the actions' options.
        {...(exportCsv ? { onExport: () => runExport() } : {})}
        {...(exportXlsx ? { onExportXlsx: () => runExportXlsx() } : {})}
        {...(printProp ? { onPrint: () => runPrint() } : {})}
        {...(columnChooser && chooserAdopters === 0
          ? {
              chooser: (
                <ColumnChooser<T>
                  ui={ui}
                  arranged={arranged}
                  onChange={setColumnState}
                />
              ),
            }
          : {})}
        {...(searchProp && !bare
          ? {
              search: (
                // `contents`: a focus listener only, no box of its own in the toolbar.
                <div
                  style={{ display: "contents" }}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setSearchFocused(false)}
                >
                  <TableSearch
                    ui={ui}
                    value={search}
                    onChange={setSearch}
                    {...(typeof searchProp === "object" &&
                    searchProp.placeholder !== undefined
                      ? { placeholder: searchProp.placeholder }
                      : {})}
                  />
                </div>
              ),
            }
          : {})}
        {...(filterable && hasActiveFilters
          ? {
              filters: (
                <FilterBar
                  et={et}
                  columns={resolved}
                  state={filters}
                  scopeKeys={scopeKeys}
                  onClear={clearFilter}
                  onClearAll={clearAllFilters}
                  ui={ui}
                />
              ),
            }
          : {})}
      >
        {toolbar}
      </TableToolbar>
      <ui.Table
        columns={tableColumns}
        items={displayed}
        getRowKey={rowKey}
        {...(emptyMessage !== undefined ? { emptyMessage } : {})}
        {...(virtualize !== undefined ? { virtualize } : {})}
        {...(cellNavigation !== undefined ? { cellNavigation } : {})}
        {...(sortable ? { onSortChange, ...(sort ? { sort } : {}) } : {})}
        {...(rowIntent
          ? { getRowIntent: (row: unknown) => rowIntent(row as T) }
          : {})}
        {...(rowClassName
          ? { getRowClassName: (row: unknown) => rowClassName(row as T) }
          : {})}
        onColumnResize={onColumnResize}
        {...(minWidth !== undefined ? { minWidth } : {})}
        {...(width !== undefined ? { width } : {})}
        {...(maxWidth !== undefined ? { maxWidth } : {})}
        {...(groupNodes !== undefined
          ? {
              groups: groupNodes,
              onToggleGroup,
              allGroupsCollapsed: !canCollapse,
              onToggleAllGroups: () => collapse.setAll(canCollapse),
            }
          : {})}
      />
      {bare ? null : (
        <TableFooter
          ui={ui}
          shown={total}
          total={items.length}
          filtered={hasActiveFilters || searchActive}
          {...(activePageSize !== undefined && !grouped
            ? {
                paging: {
                  page,
                  pageCount,
                  pageSize: activePageSize,
                  pageSizeOptions: sizeOptions,
                  onPage: setPage,
                  onPageSize: setPageSize,
                },
              }
            : {})}
        />
      )}
    </div>
  );

  return chooserAccess ? (
    <ColumnChooserContext.Provider value={chooserAccess}>
      {body}
    </ColumnChooserContext.Provider>
  ) : (
    body
  );
}

export const SpeelTable = forwardRef(SpeelTableInner) as unknown as <
  T extends object,
>(
  props: SpeelTableProps<T> & { ref?: Ref<SpeelTableHandle> },
) => JSX.Element;
