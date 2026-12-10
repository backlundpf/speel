/**
 * The showcase's map from what the tracker does to the speel capabilities doing it. Keys are
 * the `data-feature` ids the app marks its areas with; the app itself never reads this file.
 */

export type SpeelPackage =
  | "@speel/core"
  | "@speel/react"
  | "@speel/identity"
  | "@speel/pnpjs"
  | "@speel/migrations";

export interface FeatureEntry {
  /** The `data-feature` id an app area carries. */
  id: string;
  /** What the user sees, in their words. */
  title: string;
  /** The speel APIs this feature is built on. */
  capabilities: readonly { pkg: SpeelPackage; api: string }[];
  /** Repo-relative paths of the docs pages that explain them. */
  docs: readonly string[];
}

/** Where `docs` paths resolve for a reader: the public repository. */
export const DOCS_BASE = "https://github.com/backlundpf/speel/blob/main/";

export const FEATURES: readonly FeatureEntry[] = [
  {
    id: "app.navigation",
    title: "Navigation and shareable links",
    capabilities: [
      { pkg: "@speel/react", api: "useUrlState (urlString, urlNumber)" },
      { pkg: "@speel/react", api: "SpeelProvider" },
    ],
    docs: [
      "packages/speel-react/docs/url-state.md",
      "packages/speel-react/docs/setup.md",
    ],
  },
  {
    id: "portfolio.table",
    title: "Projects table",
    capabilities: [
      {
        pkg: "@speel/react",
        api: "SpeelEntityTable (self-loading, reload handle)",
      },
      {
        pkg: "@speel/react",
        api: "columns: field refs, .with(), custom columns",
      },
      { pkg: "@speel/react", api: "search, column filters, columnChooser" },
      { pkg: "@speel/react", api: "groupBy (from an adapter Menu)" },
      { pkg: "@speel/react", api: "toolbar slot, width" },
      { pkg: "@speel/react", api: "exportXlsx, exportCsv, print" },
      { pkg: "@speel/react", api: "rowActions" },
      { pkg: "@speel/core", api: "DbSet queries, remove + saveChangesAsync" },
    ],
    docs: [
      "packages/speel-react/docs/tables.md",
      "packages/speel-react/docs/table-columns.md",
      "packages/speel-react/docs/table-filtering.md",
      "packages/speel-react/docs/table-grouping.md",
      "packages/speel-react/docs/table-export.md",
      "packages/speel-core/docs/querying.md",
    ],
  },
  {
    id: "portfolio.views",
    title: "Saved and shared views",
    capabilities: [
      { pkg: "@speel/react", api: "useTableViews (defaultViews, picker)" },
      { pkg: "@speel/react", api: "createEntitySharedViewStore" },
      { pkg: "@speel/core", api: "SharedTableView" },
      { pkg: "@speel/identity", api: "UserSetting (per-user view store)" },
      { pkg: "@speel/identity", api: "AuthorizationService.hasPermission" },
      { pkg: "@speel/migrations", api: "createList (Speel Shared Views)" },
    ],
    docs: [
      "packages/speel-react/docs/table-views.md",
      "packages/speel-react/docs/user-settings.md",
      "packages/speel-identity/docs/permissions.md",
    ],
  },
  {
    id: "project.form",
    title: "Project form",
    capabilities: [
      { pkg: "@speel/react", api: "useOverlays().showForm (sections, modes)" },
      {
        pkg: "@speel/core",
        api: "hasValidation, conditional isRequired, isEnabled",
      },
      { pkg: "@speel/core", api: "hasCodec (object-valued choice)" },
      {
        pkg: "@speel/core",
        api: "hasOptionsQueryAsync(searchesDisplayField())",
      },
      { pkg: "@speel/react", api: "createsByForm, createsByDisplayField" },
      { pkg: "@speel/core", api: "relationship fixup (nav wins)" },
    ],
    docs: [
      "packages/speel-react/docs/forms.md",
      "packages/speel-react/docs/surfaces.md",
      "packages/speel-core/docs/forms.md",
      "packages/speel-core/docs/selection.md",
    ],
  },
  {
    id: "workspace.header",
    title: "Project header",
    capabilities: [
      {
        pkg: "@speel/core",
        api: "where(Id eq) + include (Owner, Reviewers, Program)",
      },
      {
        pkg: "@speel/react",
        api: "useOverlays().showForm (edit in a panel), confirm",
      },
      { pkg: "@speel/react", api: "adapter Menu, IconButton, Link" },
      {
        pkg: "@speel/core",
        api: "createScope (delete a project with its records)",
      },
    ],
    docs: [
      "packages/speel-core/docs/loading.md",
      "packages/speel-react/docs/surfaces.md",
      "packages/speel-react/docs/feedback.md",
      "packages/speel-core/docs/scopes.md",
    ],
  },
  {
    id: "workspace.sections",
    title: "Project sections and links",
    capabilities: [
      {
        pkg: "@speel/react",
        api: "useUrlState (history push for places, replace for corrections)",
      },
    ],
    docs: ["packages/speel-react/docs/url-state.md"],
  },
  {
    id: "workspace.overview",
    title: "Project overview",
    capabilities: [
      {
        pkg: "@speel/react",
        api: "SpeelForm (view mode, allowEdit false, chosen fields)",
      },
      { pkg: "@speel/react", api: "adapter ProgressBar, Link, Spinner" },
      {
        pkg: "@speel/core",
        api: "where (ProjectId eq) over Tasks and Milestones",
      },
      { pkg: "@speel/core", api: "include (Reviewers): a multi-person nav" },
    ],
    docs: [
      "packages/speel-react/docs/forms.md",
      "packages/speel-core/docs/querying.md",
      "packages/speel-core/docs/loading.md",
    ],
  },
  {
    id: "tasks.list",
    title: "Task list",
    capabilities: [
      {
        pkg: "@speel/react",
        api: "SpeelEntityTable query (where, orderBy), search, Excel export",
      },
      { pkg: "@speel/react", api: "toolbar slot, width" },
      { pkg: "@speel/migrations", api: "alterField (due date to date-only)" },
      { pkg: "@speel/core", api: "@ManyToOne to Principal (Assigned to)" },
      {
        pkg: "@speel/core",
        api: "createScope (delete a task with its comments)",
      },
    ],
    docs: [
      "packages/speel-react/docs/tables.md",
      "packages/speel-core/docs/relationships.md",
      "packages/speel-core/docs/scopes.md",
    ],
  },
  {
    id: "task.detail",
    title: "Task detail and comments",
    capabilities: [
      { pkg: "@speel/react", api: "SpeelPanel (content variant)" },
      {
        pkg: "@speel/react",
        api: "SpeelForm (app-controlled view/edit, sections, onCancel)",
      },
      {
        pkg: "@speel/core",
        api: "include(c => c.Author) (system person field)",
      },
      { pkg: "@speel/core", api: "createScope (insert a comment)" },
    ],
    docs: [
      "packages/speel-react/docs/surfaces.md",
      "packages/speel-core/docs/loading.md",
      "packages/speel-core/docs/scopes.md",
    ],
  },
  {
    id: "tasks.board",
    title: "Task board",
    capabilities: [
      { pkg: "@speel/core", api: "where + include (Assigned to)" },
      {
        pkg: "@speel/core",
        api: "createScope: a tracked status change saved on its own",
      },
      { pkg: "@speel/core", api: "ctx.entry(e).reload() after a scope save" },
      {
        pkg: "@speel/react",
        api: "adapter Menu (keyboard move, open, delete), IconButton, SearchBox",
      },
      { pkg: "@speel/core", api: "@DateTimeField displayFormat DateOnly" },
    ],
    docs: [
      "packages/speel-core/docs/scopes.md",
      "packages/speel-core/docs/saving.md",
      "packages/speel-core/docs/relationships.md",
    ],
  },
  {
    id: "milestones.table",
    title: "Milestones",
    capabilities: [
      { pkg: "@speel/core", api: "@Entity / field decorators (Milestone)" },
      {
        pkg: "@speel/core",
        api: "conditional required (Actual date once Complete)",
      },
      {
        pkg: "@speel/react",
        api: "SpeelEntityTable query (orderBy), toolbar slot, width",
      },
    ],
    docs: [
      "packages/speel-core/docs/modeling.md",
      "packages/speel-react/docs/tables.md",
    ],
  },
  {
    id: "files.library",
    title: "Project files",
    capabilities: [
      { pkg: "@speel/core", api: "SpeelDocument (document library entity)" },
      {
        pkg: "@speel/react",
        api: "showDocumentForm (upload, Folder placement via FileDirRef)",
      },
      {
        pkg: "@speel/react",
        api: "SpeelTable over the app's own query (custom columns, toolbar slot)",
      },
    ],
    docs: [
      "packages/speel-core/docs/files.md",
      "packages/speel-react/docs/forms.md",
      "packages/speel-react/docs/tables.md",
    ],
  },
  {
    id: "risks.table",
    title: "Project risks",
    capabilities: [
      {
        pkg: "@speel/core",
        api: "@OneToMany / @ManyToOne decorators (Risk ↔ Mitigation)",
      },
      {
        pkg: "@speel/core",
        api: "where … in (chunked); include (the owner, the project lookup)",
      },
      {
        pkg: "@speel/react",
        api: "SpeelTable items mode: computed columns with sort and export values",
      },
    ],
    docs: [
      "packages/speel-core/docs/relationships.md",
      "packages/speel-core/docs/loading.md",
      "packages/speel-react/docs/tables.md",
      "packages/speel-react/docs/table-columns.md",
    ],
  },
  {
    id: "risk.panel",
    title: "Risk detail: close, reopen, mitigations",
    capabilities: [
      { pkg: "@speel/react", api: "SpeelPanel, SpeelForm view ⇄ edit" },
      {
        pkg: "@speel/core",
        api: "DbSet.clone as a form draft + createScope: Close in a one-question form",
      },
      {
        pkg: "@speel/core",
        api: "createScope + entry().reload(): Reopen with nothing left pending",
      },
      {
        pkg: "@speel/core",
        api: "conditional required (Closed date once closed)",
      },
      {
        pkg: "@speel/core",
        api: "fill-in ChoiceField (a written-in mitigation strategy)",
      },
      {
        pkg: "@speel/react",
        api: "showForm modal over a panel; SpeelTable items mode",
      },
    ],
    docs: [
      "packages/speel-react/docs/surfaces.md",
      "packages/speel-react/docs/forms.md",
      "packages/speel-react/docs/fields.md",
      "packages/speel-core/docs/entities.md",
      "packages/speel-core/docs/scopes.md",
    ],
  },
  {
    id: "risks.register",
    title: "Portfolio risk register",
    capabilities: [
      {
        pkg: "@speel/react",
        api: "useTableViews + shared view store over a SpeelTable",
      },
      { pkg: "@speel/react", api: "groupBy (project, owner)" },
      { pkg: "@speel/react", api: "exportXlsx, print" },
      {
        pkg: "@speel/core",
        api: "include through a lookup (the risk's project); app-side row rule",
      },
    ],
    docs: [
      "packages/speel-react/docs/table-views.md",
      "packages/speel-react/docs/table-grouping.md",
      "packages/speel-react/docs/table-export.md",
      "packages/speel-core/docs/loading.md",
    ],
  },
  {
    id: "overview.topRisks",
    title: "Top risks on the Overview",
    capabilities: [
      {
        pkg: "@speel/core",
        api: "values computed in the app over loaded rows (no stored rating)",
      },
      { pkg: "@speel/react", api: "ui.Link, ui.Spinner" },
    ],
    docs: ["packages/speel-core/docs/querying.md"],
  },
  {
    id: "status.month",
    title: "Monthly status: start, submit, back to draft",
    capabilities: [
      {
        pkg: "@speel/core",
        api: "decorator entity: required only to submit (state-dependent required), a validations rule on Month",
      },
      {
        pkg: "@speel/react",
        api: "SpeelForm custom actions over EntityForm: form.setFieldValue, then submit",
      },
      {
        pkg: "@speel/react",
        api: "form rollback: a failed save leaves the typing and nothing pending",
      },
      {
        pkg: "@speel/core",
        api: "createScope + anyAsync: one status per project per month, checked before Start",
      },
    ],
    docs: [
      "packages/speel-core/docs/modeling.md",
      "packages/speel-react/docs/forms.md",
      "packages/speel-core/docs/scopes.md",
      "packages/speel-core/docs/querying.md",
    ],
  },
  {
    id: "status.history",
    title: "Past months",
    capabilities: [
      { pkg: "@speel/react", api: "SpeelTable items mode" },
      {
        pkg: "@speel/react",
        api: "showForm view mode with allowEdit: false (read-only panel)",
      },
    ],
    docs: [
      "packages/speel-react/docs/tables.md",
      "packages/speel-react/docs/surfaces.md",
    ],
  },
  {
    id: "overview.latestStatus",
    title: "Latest status and reported health",
    capabilities: [
      {
        pkg: "@speel/core",
        api: "values computed in the app over loaded rows (health is never stored)",
      },
      {
        pkg: "@speel/core",
        api: "include of a reference (each status with its project)",
      },
    ],
    docs: [
      "packages/speel-core/docs/querying.md",
      "packages/speel-core/docs/loading.md",
    ],
  },
  {
    id: "reports.month",
    title: "Monthly report: month, state, finalise and reopen",
    capabilities: [
      { pkg: "@speel/react", api: "useUrlState (the month, replaced)" },
      {
        pkg: "@speel/identity",
        api: "groups.getByName + groups.isMember (Report Managers)",
      },
      {
        pkg: "@speel/core",
        api: "createScope saves: finalise (Finalising, then Finalised) and reopen",
      },
      { pkg: "@speel/react", api: "confirm and tasks.run (blocking)" },
    ],
    docs: [
      "packages/speel-react/docs/url-state.md",
      "packages/speel-identity/docs/identity.md",
      "packages/speel-core/docs/scopes.md",
      "packages/speel-react/docs/surfaces.md",
    ],
  },
  {
    id: "reports.progress",
    title: "Who has submitted",
    capabilities: [
      { pkg: "@speel/core", api: "no-tracking queries (asNoTracking)" },
      {
        pkg: "@speel/core",
        api: "values computed in the app over loaded rows",
      },
    ],
    docs: ["packages/speel-core/docs/querying.md"],
  },
  {
    id: "reports.sections",
    title: "The monthly pack: live preview and frozen snapshot",
    capabilities: [
      {
        pkg: "@speel/core",
        api: "@JsonShape, @JsonField and @MultiJsonField (a finalised month's sections)",
      },
      { pkg: "@speel/react", api: "SpeelTable items mode over a JSON shape" },
      {
        pkg: "@speel/react",
        api: "exportXlsx through the table handle (the export on the heading row)",
      },
    ],
    docs: [
      "packages/speel-core/docs/shapes.md",
      "packages/speel-react/docs/tables.md",
      "packages/speel-react/docs/table-export.md",
    ],
  },
  {
    id: "report.print",
    title: "The printed monthly pack",
    capabilities: [
      {
        pkg: "@speel/core",
        api: "plain print layout rendered from the frozen ReportSnapshot (Json shapes)",
      },
      {
        pkg: "@speel/core",
        api: "React portal into a print window (an app technique over the snapshot)",
      },
    ],
    docs: ["packages/speel-core/docs/shapes.md"],
  },
];
