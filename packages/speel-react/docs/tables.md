# Tables

## What & when

`@speel/react` ships two table components. `SpeelEntityTable` is the self-loading
variant: it fetches from the `DbContext`, owns the loading/error states, and exposes a
reload handle via `ref`. `SpeelTable` is a pure data table: the caller passes the items
array and owns all data fetching — useful when you need custom queries, manual `expand`
calls, or any other fetch logic that the automatic variant cannot express. Both components
sort and filter by field type with no per-column configuration required.

## Canonical example

```tsx
import React from "react";
import {
  SpeelEntityTable,
  useOverlays,
  type SpeelEntityTableHandle,
} from "@speel/react";
import { Project } from "../entities/Project";

function ProjectsView() {
  const tableRef = React.useRef<SpeelEntityTableHandle>(null);
  const { toast, showForm } = useOverlays();

  const editProject = async (p: Project) => {
    const { action } = await showForm({
      title: `Edit: ${p.Title ?? ""}`,
      entity: p,
      mode: "edit",
    });
    if (action === "submit") {
      toast.success("Project saved");
      tableRef.current?.reload();
    }
  };

  return (
    <SpeelEntityTable
      ref={tableRef}
      of={Project}
      columns={(p) => [p.Title, p.Status, p.DueDate, p.Owner]}
      rowActions={{ onEdit: (p) => void editProject(p) }}
      emptyMessage="No projects yet."
      loadingMessage="Loading…"
    />
  );
}
```

## Capabilities

### `SpeelEntityTable` — self-loading

`SpeelEntityTable` calls `db.set(of)` on mount, auto-expands every non-inverse
navigation so related display values appear without a manual `expand`, and re-fetches
on each `reload()` call. It accepts the same column/sort/filter/row-action props as
`SpeelTable` via `SpeelEntityTableProps`, but `items` is omitted — the component owns
that array.

**`query` prop.** Supply `query={(set) => set.filter(p => p.IsActive)}` to apply a
custom query before the auto-expand runs. The function is captured in a ref so an inline
arrow does not retrigger the effect.

**Reload handle.** Attach a `ref` typed as `SpeelEntityTableHandle` and call
`ref.current.reload()` to refetch after a create or delete. The inner `SpeelTable`
stays **mounted and hidden** during every reload — the spinner overlays the table but
does not unmount it — so sort order and filter state survive the refetch.

**Loading and error states.** A `Spinner` (with optional `loadingMessage`) shows while
the first load or a reload is in flight. Fetch errors render in a `MessageBar`.

### `SpeelTable` — pure data table

`SpeelTable` requires `items: readonly T[]` and renders exactly what it receives. Reach
for it when the caller owns the fetch — for example, to control the exact `expand` set
or compose results from multiple sets before rendering. Its `of` may also be a JSON shape
(`@JsonShape`), for rows that live inside a Json column — a frozen report section; shape rows
have no key, so they key by `getRowKey`, else by position.

### Columns

Omitting `columns` renders all model properties (minus the key and FK-backing columns)
followed by all navigations. Anything the model marks `isVisible(false)` — property or
navigation, including `SpeelDocument`'s injected file fields — stays out of that default
set; an explicit column spec can still name it.

Name fields through the `(p) => [...]` callback: each `p.Field` brings that field's display
name, cell renderer, sort, and filter from the model, and `p.Field.with({ ... })` adds options
such as a width, a header, or a custom cell while staying keyed to the field. Custom columns,
column widths and table bounds, wrapping, hover titles, and controls in a header are on
[table columns](table-columns.md).

```tsx
columns={(p) => [p.Title, p.Status.with({ width: 120 }), p.DueDate]}
```

### Opening pre-filtered, sorting, filtering, and searching

Every model-backed column sorts and filters by its field type with no configuration;
`defaultTableState` opens the table on filters the user can see and clear, and `search` adds
a toolbar search over the visible text. All of it is on
[table sort, filter, and search](table-filtering.md).

### Row emphasis

`rowIntent` marks a whole row semantically and each skin picks the colours, so the same
predicate reads consistently everywhere — `'success' | 'warning' | 'error' | 'muted'`, or
`undefined` for a normal row. When that vocabulary does not fit, `rowClassName` takes a class.

### Choosing columns

`columnChooser` adds a toolbar control for showing, hiding, and reordering columns — drag a row
or use its move buttons — plus a reset. The arrangement is part of one lifted value:
`tableState` controls columns, sort, filters, and paging together, `defaultTableState` seeds
it, and `onTableStateChange` reports every change in **both** modes, so an app can persist
without owning it. Widths from a header drag are the exception: they stick across sorting,
filtering, paging, and `reload()`, but they are session-only — never part of the lifted state,
never reported, and gone on refresh. A width authored into a column descriptor or a saved view
still applies as the baseline the drag floats on top of.

The column arrangement is an _overlay_ on `columns`: entries naming a column that no longer
exists are ignored, and columns it does not mention are appended — so adding a property to the
model reaches users who have already customised their table. For saved views over that state,
shareable links, and the `scope` layer, see [table views](table-views.md).

### Paging

`pageSize` switches on a pager over the filtered-and-sorted set, with a rows-per-page picker
(`pageSizeOptions`, defaulting to 10/25/50/100). Omitted, every row renders. Paging is
client-side: it makes a long list navigable, but the fetch still pulls everything. The footer
reads `‹ Page [2] of 7 ›` — the page is a picker, so a distant page is one pick away rather
than five clicks — with the item count at the other end of the same line.

### An empty table

A table given no items at all shows its `emptyMessage` alone: no search box, and no footer
with "0 items". Your own `toolbar` content (a New button) stays, and so do the chips of any
active filter, so a view's filter stays visible and clearable. Search text keeps the box, its
text and focus, and the count. When there are items but the search or a filter matches none,
everything stays and the footer says `0 of 12 items`.

### Grouping

`groupBy` folds the matched rows into nested, collapsible, counted groups by a column or a
computed value, with an expand/collapse-all button. A grouped table is unpaged. See
[table grouping](table-grouping.md).

### Export and print

`exportCsv`, `exportXlsx`, and `print` add toolbar actions that write out every matched row
and the visible columns — as CSV, as a typed Excel workbook, or as a print report. See
[table export](table-export.md).

### Row actions

`rowActions={{ onView?, onEdit?, onDelete?, custom? }}` renders icon buttons in a
trailing actions column. Each callback receives the row entity. Any subset can be
provided; if none are given the column is omitted entirely. `custom` adds
domain-specific actions after the built-ins:

```tsx
rowActions={{ onEdit, custom: [
  { key: 'upload', iconName: 'Upload', title: 'Upload artifact',
    onClick: (p) => void uploadArtifact(p) },
] }}
```

When what a user may do varies by row — item permissions, the row's status — `available(action,
row)` hides an action on rows where it returns `false`; built-ins are keyed `"view"`, `"edit"`,
`"delete"` and custom actions by their `key`. A hidden action leaves its slot empty, so the rest
line up down the column. `ariaLabel(action, row)` names each row's button ("Edit item 7").
The buttons fit the row's line — 24px in the v8 skin, the line height in shadcn — so a row
with actions is no taller than one without.

### Editable tables

Cells can hold editors through a column's `render`. `cellNavigation="tab"` lets Tab and
Shift+Tab walk those editors across a row and on to the next, for keyboard data entry. A table
virtualizes its rows in the v8 skin, drawing only those in view; `virtualize={false}` draws
them all — for a small table of live inputs — and `cellNavigation="tab"` implies it unless
`virtualize` is `true`, since Tab can only reach rows that are drawn. A table inside a modal
or panel virtualizes against the surface's scrolling body.

## Boundaries & gotchas

- **`items` is required on `SpeelTable`** — it is a pure renderer with no internal
  fetch. If you accidentally omit it, TypeScript will flag the call site.

- **`SpeelTable` has no loading state.** Before your own fetch resolves, `items={[]}` is an
  empty table, and shows the empty message. Show your own spinner until the items arrive, as
  `SpeelEntityTable` does.

- **Sort/filter state survives reload.** Because `SpeelEntityTable` keeps the inner
  `SpeelTable` mounted (hidden) during a reload, any sort or filter the user has applied
  is preserved when new data arrives. Unmounting the component resets it.

- **Auto-expand covers only outbound navs.** `SpeelEntityTable` automatically expands
  navigations whose FK lives on the entity itself — references, user fields, and
  multi-value lookups alike. Inverse-FK collections (e.g. child items pointing
  back at a parent) are not auto-loaded — they would be an N+1 per row and are not
  typical table columns. Use `SpeelTable` with a manual query if you need them.

- **Entity or shape must be registered.** `SpeelTable` (and by extension `SpeelEntityTable`)
  throws immediately if the `of` constructor is not registered in the model. Check
  `onModelCreating` in your context class.

- **Derived values live in a side map.** `items` must be model entities, since columns
  resolve against `EntityType` metadata. When a row's display values come from elsewhere — a
  parent loaded in the same pass, a computed count, a value masked by business rules — derive
  them once and let the column callbacks close over the result:

  ```tsx
  const view = React.useMemo(
    () => new Map(rows.map((r) => [r.Id, { masked: mask(r, parents), daysOpen: age(r) }])),
    [rows, parents],
  );

  columns={[
    { key: 'Status',
      render:      (r) => <StatusPill value={view.get(r.Id)!.masked} />,
      sortValue:   (r) => view.get(r.Id)!.masked,
      filterValue: (r) => view.get(r.Id)!.masked,
      exportValue: (r) => view.get(r.Id)!.masked },
  ]}
  ```

  The masked value goes to all four: search, export, and the hover title read `exportValue`,
  since the pill's text is inside your component, out of the table's reach — see
  [table columns](table-columns.md#descriptors-and-custom-columns).

- **Columns keep their widths; the table scrolls.** A table without bounds is exactly as wide
  as its columns — each at a live drag, else a view or descriptor width, else a default for its
  field kind, never narrower than its header's longest word — and nothing stretches to fill the
  container: give it `minWidth="100%"` to fill the container through the columns that grow, or
  `maxWidth="100%"` to fit it by squeezing the text-like columns. When the columns still need more
  room, the table scrolls horizontally, header and rows together, rather than compressing
  sixteen columns into slivers, and nothing outside the table moves sideways. A drag is still
  session-only: it never enters the lifted state and is gone on refresh. Grow and shrink
  weights, column bounds, and the defaults by kind are on
  [table columns](table-columns.md#column-widths).
