---
"@speel/react": minor
---

Polish for every consumer of the built-in skins:

- `IconButtonProps.toggled` is a toggle: both skins render `aria-pressed` for it. The column chooser and the header filters are disclosures: they say `aria-expanded` and look active without claiming a pressed state. The modal fullscreen button says `aria-pressed`. A skin of your own: the column chooser no longer passes `toggled` while open, so show an open disclosure from `ariaExpanded`, as both built-in skins now do.
- The form section rule takes its colour from the text colour, so it follows any theme, dark included. A `FieldDisplay` label is muted (12px in Fluent v8), reading as a label rather than an input caption.
- A content-mode `SpeelModal` or `SpeelPanel` with no `actions` (absent, `null`, `false` or `[]`) draws no footer bar. The Fluent v8 modal shows its footer separator only while the body scrolls, and its header and footer rules use the theme's divider colour.
- A `SpeelTable` with no items and no search text shows its empty message alone, without a search box or an item count; an active filter keeps only its chip, so it stays clearable.
- Fluent v8 table cells are centred vertically, and row action buttons fit the row, so a row with actions is no taller than a plain row. The shadcn skin's row action buttons are trimmed to the line height for the same reason.
