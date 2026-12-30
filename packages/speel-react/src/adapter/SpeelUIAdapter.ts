import type { AriaAttributes, ComponentType, ReactNode } from "react";
import type { SpeelActions } from "../actions.js";

/** The label/validation/disabled chrome shared by every field primitive. */
export interface FieldChrome {
  label?: string;
  /**
   * The control's accessible name when no `label` is shown — an editor in a table cell, a
   * picker whose caption reads inline beside it (the footer's `Page [1] of 3`). With a
   * `label`, the label names the control and this is ignored.
   */
  ariaLabel?: string;
  required?: boolean;
  disabled?: boolean;
  error?: string;
  description?: string;
}

export interface TextInputProps extends FieldChrome {
  value: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  multiline?: boolean;
  maxLength?: number;
  /** Shown while the input is empty. */
  placeholder?: string;
  /** Multiline only: the box grows with its content. Unset = the skin's default. */
  autoGrow?: boolean;
}

export interface RichTextInputProps extends FieldChrome {
  /** HTML string, as stored in the SP rich text Note field. Empty field = "". */
  value: string;
  onChange: (html: string) => void;
  onBlur?: () => void;
}

export interface NumberInputProps extends FieldChrome {
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  onBlur?: () => void;
  min?: number;
  max?: number;
  step?: number;
  prefix?: string;
  suffix?: string;
  /** Shown while the input is empty. */
  placeholder?: string;
}

export interface OptionItem {
  key: string;
  text: ReactNode;
  data: unknown;
}

export interface DropdownProps extends FieldChrome {
  value: unknown;
  onChange: (v: unknown) => void;
  options: OptionItem[];
  multiselect?: boolean;
  /** Shown while nothing is picked — what an empty pick means ("None = all"). */
  placeholder?: string;
}

export interface RadioGroupProps extends FieldChrome {
  value: unknown;
  onChange: (v: unknown) => void;
  options: OptionItem[];
  /**
   * Present only for a single-select fill-in Choice: a final "Other" radio with a text
   * box beside it. Typing calls `onTextChange` with the raw text (the caller trims it).
   * Absent, the skin behaves exactly as without it.
   */
  other?: RadioGroupOther;
}

/** The "Other" lifecycle a {@link RadioGroupProps} hands its skin. */
export interface RadioGroupOther {
  /** The fill-in text; "" when none. */
  text: string;
  onTextChange(text: string): void;
  /**
   * Whether Other is the chosen radio. Owned by the field body, not derived by the
   * skin from `value`: an Other picked with an empty box is still Other.
   */
  selected: boolean;
  /** The user picked the Other radio itself (not its text box). */
  onSelect(): void;
  /** The radio's label. Defaults to "Other". */
  label?: string;
}

export interface CheckboxProps extends FieldChrome {
  checked: boolean;
  onChange: (v: boolean) => void;
  /**
   * Shows the mixed state ("some selected") over `checked`. A click on a mixed box
   * reports `true`; the caller then clears `indeterminate`.
   */
  indeterminate?: boolean;
}

export interface DatePickerProps extends FieldChrome {
  value: Date | undefined;
  onChange: (v: Date | undefined) => void;
  minDate?: Date;
  maxDate?: Date;
  showTime?: boolean;
}

export interface PersonaItem {
  key: string;
  text: string;
  secondaryText?: string;
  data: unknown;
}

export interface PeoplePickerProps extends FieldChrome {
  value: PersonaItem[];
  onChange: (v: PersonaItem[]) => void;
  onResolveSuggestions: (query: string) => Promise<PersonaItem[]>;
  multi?: boolean;
}

/**
 * A searchable picker over typed options — the general-typed sibling of `PeoplePicker`,
 * for lookups and any other field whose choices are fetched rather than listed up front.
 */
export interface ComboboxProps extends FieldChrome {
  /** Always an array; a single-value field passes 0..1 and reads v[0] back. */
  value: OptionItem[];
  onChange: (v: OptionItem[]) => void;
  onResolveSuggestions: (query: string) => Promise<OptionItem[]>;
  multi?: boolean;
  /**
   * Shown when a query came back with nothing and the list has no rows. A skin lists the
   * held `value` alongside the suggestions, so a page that omits it still shows it; on a
   * typed search, list a held value the search did not return only when its own text
   * contains what was typed. Otherwise it is no result, and listing it beside this line
   * contradicts it.
   */
  noResultsText?: string;
  /**
   * Present only when the field can create what the user typed. The skin then owns an
   * Add row: shown when the trimmed text is non-empty and no suggestion's string `text`
   * equals it ignoring case, after the suggestions (replacing the no-results line when
   * there are none). Absent, the skin behaves exactly as without it.
   */
  create?: ComboboxCreate;
  /** Shown in the empty box while nothing is picked. The skin's own hint otherwise. */
  placeholder?: string;
}

/** The create lifecycle a {@link ComboboxProps} hands its skin. */
export interface ComboboxCreate {
  /**
   * Called with the trimmed text when the user picks the Add row. The caller does the
   * work, sets the field's value on success, and reports progress through `state`.
   */
  onCreate(text: string): void;
  /**
   * `adding` — the row reads `Adding "<text>"…` and ignores picks. `failed` — it reads
   * `Could not add "<text>"`, with `message` as its accessible description; picking it
   * again retries.
   */
  state:
    | { kind: "idle" }
    | { kind: "adding"; text: string }
    | { kind: "failed"; text: string; message: string };
}

export interface FileInputProps extends FieldChrome {
  /** The chosen file; undefined = none chosen yet. */
  value: File | undefined;
  onChange: (v: File | undefined) => void;
  /** Native accept filter, e.g. '.pdf,.docx'. */
  accept?: string;
}

export interface ButtonProps {
  text: string;
  /** The `<button>` element's id — how a surface finds the button to focus. */
  id?: string;
  onClick?: () => void;
  /** `danger` marks a destructive action (the skin renders it in its error color). */
  appearance?: "primary" | "secondary" | "subtle" | "danger";
  type?: "button" | "submit";
  disabled?: boolean;
  /** Accessible name, when the visible text is not one — a status glyph, a bare view name. */
  ariaLabel?: string;
  /** Whether the popup this button opens is showing (`aria-expanded`). */
  ariaExpanded?: boolean;
  /** What this button opens (`aria-haspopup`): `"dialog"` for a popover, `"menu"` for a menu. */
  ariaHasPopup?: AriaAttributes["aria-haspopup"];
  /** The id of what this button opens (`aria-controls`); undefined while it is not on the page. */
  ariaControls?: string | undefined;
  /** Marks this button as the current item of a set (`aria-current`) — the open screen in a
   *  navigation bar, the selected step of a wizard. */
  ariaCurrent?: AriaAttributes["aria-current"];
  /** Skin icon name (Fluent icon name in the v8 skin), rendered before the text. */
  iconName?: string;
  /**
   * Hover/focus hint, also the button's accessible description. Shows while the button
   * is disabled too — the place to say why ("Tick rows first").
   */
  tooltip?: string;
}

/**
 * A link — identical to a real link in the skin, whichever form it takes. With `href` it is an
 * `<a>` (open in new tab, copy link and middle click work); `onClick` then replaces navigation on a
 * plain left click only, so an SPA can update the page while a modified click still opens a tab.
 * Without `href` it is a `<button>` that looks the same.
 */
export interface LinkProps {
  text: string;
  href?: string;
  onClick?: () => void;
  /** `_blank` adds `rel="noreferrer noopener"`. */
  target?: string;
  ariaLabel?: string;
  disabled?: boolean;
}

export interface IconButtonProps {
  iconName: string; // skin icon name (Fluent icon name in the v8 skin)
  title: string; // tooltip + accessible name (icon-only button)
  onClick?: () => void;
  disabled?: boolean;
  /**
   * A toggle: rendered pressed, with `aria-pressed`. Not for buttons that open a popover;
   * those use `ariaExpanded`.
   */
  toggled?: boolean;
  /** Accessible name when it should say more than the tooltip ("Edit item 7"); defaults to `title`. */
  ariaLabel?: string;
  /** Whether the popup this button opens is showing (`aria-expanded`). */
  ariaExpanded?: boolean;
  /** What this button opens (`aria-haspopup`): `"dialog"` for a popover, `"menu"` for a menu. */
  ariaHasPopup?: AriaAttributes["aria-haspopup"];
  /** The id of what this button opens (`aria-controls`); undefined while it is not on the page. */
  ariaControls?: string | undefined;
}

export interface SpinnerProps {
  label?: string;
}

export interface ProgressBarProps {
  label?: string;
  value?: number; // 0..1; undefined → indeterminate
}

export interface MessageBarProps {
  intent: "info" | "success" | "warning" | "error";
  children: ReactNode;
  /** When set, the bar shows a native dismiss control (styled to match the bar). */
  onDismiss?: () => void;
  /** The bar's action slot — an action array or any node; render it with `SpeelActionBar`. */
  actions?: SpeelActions;
  /** Long messages wrap with the actions below (true) or stay on one line with the
   *  actions beside the text (false). Unset = the skin's default. */
  multiline?: boolean;
}

/**
 * Where focus goes when a surface closes. Unset: back to what had focus when it opened.
 * An element, or a function called at close: there instead (falling back to the opener
 * when it resolves to nothing). `false`: speel leaves focus alone. Never scrolls the page.
 */
export type ReturnFocusTarget =
  HTMLElement | (() => HTMLElement | null | undefined) | false;

/**
 * A panel's size, as CSS lengths in strings (`"640px"`, `"40vw"`). Deliberately not
 * `CSSProperties`: only sizing keys, so nothing here can fight the skin's own layout.
 */
export interface PanelStyle {
  /** Replaces the width `size` would set. */
  width?: string;
  /** Width cap; the screen still wins (a modal never exceeds 96vw). */
  maxWidth?: string;
}

/** A modal's size and placement, as CSS lengths in strings — see {@link PanelStyle}. */
export interface ModalStyle extends PanelStyle {
  /** Replaces the height `size` would set. `"auto"`: fit the content, up to the cap. */
  height?: string;
  /** Height cap; the screen still wins (a modal never exceeds 92vh). */
  maxHeight?: string;
  /** The top edge, from the viewport top. Unset: centred. Auto height then grows down. */
  top?: string;
  /** The left edge, from the viewport left. Unset: centred. */
  left?: string;
}

export interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  /**
   * The surface's accessible name when it has no `title` (a title names it, and wins).
   * A surface with neither is unnamed; skins warn about that in development.
   */
  ariaLabel?: string;
  blocking?: boolean;
  size?: "small" | "medium" | "large";
  children: ReactNode;
  footer?: ReactNode;
  /** User can resize the surface (skin applies the default when undefined). */
  resizable?: boolean;
  /** Modal only: drag by the title bar. */
  draggable?: boolean;
  /** Modal only: show a fullscreen toggle in the title bar. */
  fullscreenToggle?: boolean;
  /** Modal only: open maximized. Seeds the initial state — the toggle still works. */
  defaultFullscreen?: boolean;
  /** Where focus goes when the surface closes — see {@link ReturnFocusTarget}. */
  returnFocus?: ReturnFocusTarget;
  /** Size and placement in CSS lengths — see {@link ModalStyle}. */
  style?: ModalStyle;
  /** Id of the element that describes the dialog (`aria-describedby`). */
  ariaDescribedBy?: string;
  /** What takes focus when the surface opens, instead of the skin's default (the first
   *  body field, else the frame). Called after the content mounts. */
  initialFocus?: () => HTMLElement | null | undefined;
}

export interface DrawerProps extends Omit<DialogProps, "style"> {
  position?: "start" | "end";
  /** Width in CSS lengths — see {@link PanelStyle}. A panel is always full height. */
  style?: PanelStyle;
}

export interface MenuItem {
  key: string;
  text: string;
  /** Skin icon name (a Fluent icon name in the v8 skin). */
  iconName?: string;
  disabled?: boolean;
  /** Marks a choice as the current one — a checkmark, not a pressed button. */
  checked?: boolean;
  /**
   * What the item does, or why it is disabled — {@link ButtonProps.tooltip}'s contract:
   * shown on hover and keyboard focus, the item's accessible description, and present
   * while `disabled` (a disabled item with a tooltip stays focusable so it can be read).
   */
  tooltip?: string;
  onClick?: () => void;
}

/** A titled run of items. The title states the scope its verbs would otherwise have to. */
export interface MenuSection {
  key: string;
  title?: string;
  items: MenuItem[];
}

/**
 * A menu, as distinct from a popover containing buttons: items are left-aligned rows with
 * icons and checkmarks, navigable by arrow key, and announced as a menu. Skins map this to
 * their own menu component rather than styling buttons to resemble one.
 */
export interface MenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactNode;
  sections: MenuSection[];
}

/** What a popover hands a trigger function: spread it onto `ui.Button` / `ui.IconButton`. */
export interface PopoverTriggerProps {
  ariaExpanded: boolean;
  ariaHasPopup: "dialog";
  /** The popup's id while it is open; undefined while closed. */
  ariaControls: string | undefined;
  /** Toggles open, so spreading these props on a button needs no click handler of its own. */
  onClick: () => void;
}

export interface PopoverProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /**
   * What opens the popover, rendered in place: a node, or a function handed the trigger's
   * aria wiring to spread onto a `ui.Button`/`ui.IconButton`. The trigger toggles `open`
   * itself; focus returns to it when the popover closes.
   */
  trigger: ReactNode | ((t: PopoverTriggerProps) => ReactNode);
  /** The popup's accessible name (it is a `dialog`). */
  label?: string;
  children: ReactNode;
}

/** Semantic row emphasis a skin renders consistently. `undefined` is the normal row. */
export type RowIntent = "success" | "warning" | "error" | "muted";

/** A table width: pixels, or a percentage of the container the table sits in. */
export type TableLength = number | `${number}%`;

/** Horizontal alignment of a column's header and cells. */
export type ColumnAlign = "start" | "center" | "end";

export interface TableColumn {
  /** Header and cell alignment; absent = start. */
  align?: ColumnAlign;
  key: string;
  header: string;
  render: (row: unknown) => ReactNode;
  width?: number;
  /** The width the column starts from when `width` is absent: the built-in skins take it as
   *  the column's flex basis, raised to the header floor. */
  defaultWidth?: number;
  /** Share of the table's spare width (CSS `flex-grow`); absent = 0. */
  grow?: number;
  /** Share of the table's shortfall, scaled by width (CSS `flex-shrink`); absent = 0. */
  shrink?: number;
  /** Narrowest the layout may make the column; absent = the skin's header floor. */
  minWidth?: number;
  /** Widest the layout may make the column; absent = unbounded. */
  maxWidth?: number;
  sortable?: boolean;
  headerFilter?: { active: boolean; content: ReactNode };
  /** Break long values onto more lines, at spaces, instead of cutting them off. */
  wrap?: boolean;
  /** A cell's full text, for a hover title when the skin has cut the cell off. */
  cellTitle?: (row: unknown) => string;
  /** Rendered in the header cell in place of `header`'s text — never as a sort button.
   *  `header` still names the column everywhere else. */
  headerContent?: ReactNode;
}

export interface TableSort {
  key: string;
  direction: "asc" | "desc";
}

/** A search field: a plain controlled input with the skin's magnifier and clear affordances. */
export interface SearchBoxProps {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  /** Accessible name; defaults to the placeholder, then "Search". */
  ariaLabel?: string;
}

/** One group header and the slice of `items` it covers. Rows stay flat, in grouped order. */
export interface TableGroupNode {
  id: string;
  header: ReactNode;
  /** The group's whole path as plain text ("Status: Open, Owner: Ann"): the toggle's
   *  accessible name, unique across a nested table (`header` is a node). */
  label: string;
  /** Rows under the group — and the length of the `items` slice it covers. */
  count: number;
  /** 0 = the outermost level. */
  level: number;
  /** Where the group's rows start in `items`. */
  startIndex: number;
  collapsed: boolean;
  /** The header is the app's own (`header` on its level): the skin renders it as given,
   *  without the progressive per-level muting it gives the default headers. */
  customHeader?: boolean;
  children?: TableGroupNode[];
}

export interface TableProps {
  columns: TableColumn[];
  items: readonly unknown[];
  getRowKey?: (row: unknown, index: number) => string;
  emptyMessage?: string;
  sort?: TableSort;
  onSortChange?: (key: string) => void;
  getRowIntent?: (row: unknown, index: number) => RowIntent | undefined;
  getRowClassName?: (row: unknown, index: number) => string | undefined;
  onColumnResize?: (key: string, width: number) => void;
  /** The table's width bounds (CSS `min-width` / `width` / `max-width`). With none, the table
   *  is exactly as wide as its columns. */
  minWidth?: TableLength;
  width?: TableLength;
  maxWidth?: TableLength;
  /** Group headers over `items`, outermost first. `items` still carries every row, those of
   *  collapsed groups included; the skin hides what a collapsed group covers. Absent = a
   *  flat table. */
  groups?: TableGroupNode[];
  /** A group's own toggle was used. The skin never tracks collapse state itself. */
  onToggleGroup?: (id: string) => void;
  /** No group on screen is expanded — so an expand/collapse-all control offers to expand. */
  allGroupsCollapsed?: boolean;
  /** A skin's own expand/collapse-all control was used (the v8 skin has one in the header,
   *  in front of the columns). Same operation as the table's toolbar button. */
  onToggleAllGroups?: () => void;
  /** `false` renders every row instead of only those scrolled into view — for a small
   *  table whose rows hold live inputs. Unset: the skin's default (the v8 skin
   *  virtualizes; the shadcn skin never does). */
  virtualize?: boolean;
  /**
   * `"tab"`: Tab and Shift+Tab move between the editors in cells, across a row and on to
   * the next, for keyboard data entry; Tab from the last leaves the table. Unset: the
   * skin's default keyboard model. It turns virtualization off unless `virtualize` is
   * `true` — Tab can only reach rows that are drawn.
   */
  cellNavigation?: "tab";
}

/** Chrome (label/required/error/description) wrapped around an arbitrary node —
 * used for view-mode displays and render-override bodies. */
export interface FieldDisplayProps extends FieldChrome {
  children: ReactNode;
}

/**
 * The bounded set of UI primitives the Speel components render. A skin (the Fluent v8 skin
 * in `@speel/react/fluent-v8`, or any other library) implements this; the high-level
 * components never import a concrete UI library. Further surface primitives
 * (Toaster/ProgressBar) join the contract in later sub-projects.
 */
export interface SpeelUIAdapter {
  TextInput: ComponentType<TextInputProps>;
  RichTextInput: ComponentType<RichTextInputProps>;
  NumberInput: ComponentType<NumberInputProps>;
  Dropdown: ComponentType<DropdownProps>;
  RadioGroup: ComponentType<RadioGroupProps>;
  Checkbox: ComponentType<CheckboxProps>;
  DatePicker: ComponentType<DatePickerProps>;
  PeoplePicker: ComponentType<PeoplePickerProps>;
  Combobox: ComponentType<ComboboxProps>;
  FileInput: ComponentType<FileInputProps>;
  Spinner: ComponentType<SpinnerProps>;
  Button: ComponentType<ButtonProps>;
  IconButton: ComponentType<IconButtonProps>;
  Link: ComponentType<LinkProps>;
  MessageBar: ComponentType<MessageBarProps>;
  ProgressBar: ComponentType<ProgressBarProps>;
  Dialog: ComponentType<DialogProps>;
  Drawer: ComponentType<DrawerProps>;
  Popover: ComponentType<PopoverProps>;
  Table: ComponentType<TableProps>;
  SearchBox: ComponentType<SearchBoxProps>;
  Menu: ComponentType<MenuProps>;
  FieldDisplay: ComponentType<FieldDisplayProps>;
}
