import * as React from "react";

/**
 * Every token use carries Fluent's default as its fallback: a Fluent panel or menu renders
 * in a layer at the end of `<body>`, outside the web part element the theme's tokens are
 * set on (`themeTokens`). Inside the shadcn skin the tokens are always defined.
 */
const t = {
  background: "var(--background, #ffffff)",
  foreground: "var(--foreground, #323130)",
  card: "var(--card, #ffffff)",
  cardForeground: "var(--card-foreground, #323130)",
  muted: "var(--muted, #f3f2f1)",
  mutedForeground: "var(--muted-foreground, #605e5c)",
  border: "var(--border, #edebe9)",
  primary: "var(--primary, #0078d4)",
  ring: "var(--ring, #0078d4)",
  success: "var(--success, #107c10)",
  warning: "var(--warning, #ff8c00)",
  danger: "var(--danger, #a4262c)",
};

/**
 * A modern SharePoint page sizes its content to the widest thing inside it (the content is
 * a `flex: 0 1 auto` item of a row, and each canvas section a float), so an app as wide as
 * its column needs two things. `.pt-app::before` is an invisible line that is thousands of
 * pixels wide unwrapped but wraps to one letter: it asks for the whole row and can always
 * give it back. `.pt-frame` is contained (`contain: inline-size`), so what it holds, a wide
 * table say, never widens the page; the line beside it keeps the app from collapsing.
 */
const FILL_LINE = "x ".repeat(600).trim();

/** Fluent's own font stack, so the app reads as Microsoft 365 in either skin. */
const FONT =
  '"Segoe UI", "Segoe UI Web (West European)", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", sans-serif';

/**
 * The tracker's one stylesheet. Classes are `pt-` prefixed; spacing is 4/8/12/16/24/32 only;
 * secondary text uses the muted-foreground token, never opacity. The one breakpoint is an
 * app width of 720px: `.pt-frame[data-narrow]`, set by `useNarrowFlag` (shared/frame.ts).
 */
export const APP_CSS = `
.pt-app {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  font-family: ${FONT};
  font-size: 14px;
  line-height: 20px;
  color: ${t.foreground};
}
.pt-app * { box-sizing: border-box; }
.pt-app::before {
  content: "${FILL_LINE}";
  display: block;
  height: 0;
  overflow: hidden;
  visibility: hidden;
}
.pt-frame { contain: inline-size; }

.pt-header {
  display: flex;
  align-items: center;
  gap: 16px;
  min-height: 40px;
  border-bottom: 1px solid ${t.border};
  margin-bottom: 24px;
}
.pt-app-name { margin: 0; font-size: 16px; line-height: 24px; font-weight: 600; }
.pt-nav { display: flex; gap: 4px; list-style: none; margin: 0; padding: 0; align-self: stretch; }
.pt-nav-item { display: flex; align-items: center; box-shadow: inset 0 -2px 0 transparent; }
.pt-nav-item[data-current] { box-shadow: inset 0 -2px 0 ${t.primary}; }

.pt-ws-header { display: grid; gap: 8px; margin-bottom: 16px; }
.pt-breadcrumb { display: flex; align-items: center; gap: 4px; font-size: 12px; line-height: 16px; }
.pt-title-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; }
.pt-title { margin: 0; font-size: 24px; line-height: 32px; font-weight: 600; min-width: 0; overflow-wrap: anywhere; }
.pt-facts {
  display: flex; align-items: center; flex-wrap: wrap; gap: 8px 24px;
  list-style: none; margin: 0; padding: 0;
  font-size: 12px; line-height: 16px;
}
.pt-facts > li { display: flex; align-items: center; gap: 4px; }
.pt-fact-label { color: ${t.mutedForeground}; }
.pt-tabs { border-bottom: 1px solid ${t.border}; margin-bottom: 16px; }
.pt-tabpanel { min-width: 0; }

/* A bulleted list, whatever the skin's reset does to lists. */
.pt-bullets { list-style: disc; margin: 0; padding-left: 20px; }
.pt-meta { font-size: 12px; line-height: 16px; color: ${t.mutedForeground}; }
/* A small heading over muted facts (a status's "From the tracker"). */
.pt-label { font-size: 12px; line-height: 16px; font-weight: 600; color: ${t.foreground}; }
.pt-prose { max-width: 72ch; white-space: pre-wrap; margin: 0; }
.pt-sr-only {
  position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; border: 0;
  overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap;
}

.pt-toolbar { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.pt-toolbar-end { margin-left: auto; display: flex; align-items: center; gap: 8px; }
/* The Reports bar: the month picker beside its state pill, sitting on the field's baseline. */
.pt-month-picker { width: 200px; max-width: 100%; }
.pt-month-state { align-self: flex-end; padding-bottom: 6px; }

.pt-card {
  background: ${t.card};
  color: ${t.cardForeground};
  border: 1px solid ${t.border};
  border-radius: 4px;
  padding: 16px;
  min-width: 0;
}
.pt-card-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 12px; }
.pt-card-note { margin: 0 0 12px; }
.pt-card-title:focus { outline: none; }
/* A heading focus is moved to after an action: no ring for a click, a ring for the keyboard. */
.pt-focus-target:focus { outline: none; }
.pt-focus-target:focus-visible { outline: 2px solid ${t.ring}; outline-offset: 2px; }
.pt-card-title:focus-visible { outline: 2px solid ${t.ring}; outline-offset: 2px; }
.pt-card-title { margin: 0; font-size: 16px; line-height: 24px; font-weight: 600; }
.pt-stack { display: grid; gap: 16px; align-content: start; min-width: 0; }

.pt-grid2 { display: grid; grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr); gap: 16px; align-items: start; }
.pt-frame[data-narrow] .pt-grid2 { grid-template-columns: minmax(0, 1fr); }

.pt-gap-top { margin-top: 12px; }
.pt-grow { flex: 1 1 auto; min-width: 0; }
.pt-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.pt-list-row { display: flex; align-items: center; gap: 8px; }
.pt-counts {
  list-style: none; margin: 12px 0 0; padding: 0;
  display: flex; flex-wrap: wrap; gap: 4px 16px;
  font-size: 12px; line-height: 16px;
}

.pt-section-toolbar { margin-bottom: 16px; }

/* The monthly report: a section is a heading over its table (never a card), one bounded column. */
.pt-report-section { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
/* A section's heading and its actions (Excel export) share one row. */
.pt-report-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 32px; }
.pt-tiles {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 12px;
  margin: 0;
}
.pt-tile { border: 1px solid ${t.border}; border-radius: 4px; padding: 12px; display: grid; gap: 4px; }
.pt-tile > dt { margin: 0; }
.pt-tile-value { margin: 0; font-size: 24px; line-height: 32px; font-weight: 600; }
.pt-filter { width: 240px; max-width: 100%; }
.pt-toggles { display: flex; gap: 4px; }
.pt-toggle { display: inline-flex; border-radius: 4px; box-shadow: inset 0 -2px 0 transparent; }
.pt-toggle[data-on] { background: ${t.muted}; box-shadow: inset 0 -2px 0 ${t.primary}; }

.pt-board {
  /* The containing block of its lanes' screen-reader text, which is absolutely placed: so
     the board's own scroll clips it, rather than it pushing a narrow page sideways. */
  position: relative;
  display: grid;
  grid-template-columns: repeat(4, minmax(200px, 1fr));
  gap: 16px;
  overflow-x: auto;
  align-items: stretch;
}
.pt-lane {
  display: flex; flex-direction: column; gap: 8px;
  min-height: 360px;
  padding: 12px;
  border-radius: 4px;
  background: ${t.muted};
  outline: 2px solid transparent;
  outline-offset: -2px;
}
.pt-lane[data-accent="danger"] { box-shadow: inset 0 2px 0 ${t.danger}; }
.pt-lane[data-drop] { outline: 2px dashed ${t.ring}; }
.pt-lane-title { margin: 0 0 4px; display: flex; align-items: center; gap: 8px; font-size: 14px; line-height: 20px; font-weight: 600; }
.pt-lane-foot { margin-top: auto; padding-top: 4px; }
.pt-task {
  display: grid; gap: 8px;
  padding: 12px;
  border-radius: 4px;
  border: 1px solid ${t.border};
  background: ${t.card};
  color: ${t.cardForeground};
  cursor: grab;
}
.pt-task[data-busy] { cursor: progress; }
.pt-task[data-busy] .pt-task-title { color: ${t.mutedForeground}; }
.pt-task-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 4px; }
.pt-task-title { min-width: 0; padding-top: 6px; overflow-wrap: anywhere; }
.pt-task-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.pt-coin { display: inline-flex; }

/* One column no wider than the panel: a wide table inside scrolls itself, rather than pushing the
   head actions and its own last columns past the panel edge. */
.pt-panel-body { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; padding-top: 16px; }
.pt-panel-head { display: flex; align-items: center; gap: 8px; }
.pt-comments { display: grid; gap: 12px; border-top: 1px solid ${t.border}; padding-top: 16px; }
/* A titled section of a panel (a risk's mitigations): ruled off like comments, one bounded column. */
.pt-panel-section { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; border-top: 1px solid ${t.border}; padding-top: 16px; }
.pt-comment-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 16px; }
.pt-comment { display: flex; align-items: flex-start; gap: 12px; }
.pt-comment-main { min-width: 0; display: grid; gap: 4px; }
.pt-comment-head { display: flex; align-items: baseline; flex-wrap: wrap; gap: 8px; }
.pt-comment-name { font-size: 14px; line-height: 20px; font-weight: 600; }

.pt-file { display: inline-flex; align-items: center; gap: 8px; min-width: 0; }
.pt-file-icon { font-size: 16px; color: ${t.mutedForeground}; }
.pt-empty {
  display: flex; flex-direction: column; align-items: center; gap: 8px;
  padding: 32px 16px;
  text-align: center;
  border: 1px dashed ${t.border};
  border-radius: 4px;
}
.pt-empty-icon { font-size: 32px; line-height: 32px; color: ${t.mutedForeground}; }

.pt-pill {
  display: inline-flex; align-items: center;
  padding: 0 8px;
  border-radius: 999px;
  background: ${t.muted};
  border: 1px solid ${t.border};
  font-size: 12px; line-height: 18px; font-weight: 600;
  white-space: nowrap;
}
.pt-health { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; line-height: 16px; font-weight: 600; white-space: nowrap; }
.pt-health[data-health="late"] { color: ${t.danger}; }
.pt-health[data-health="on-track"], .pt-health[data-health="done"] { color: ${t.success}; }
.pt-health[data-health="due-soon"] { color: ${t.foreground}; }
.pt-health[data-health="due-soon"] .pt-health-icon { color: ${t.warning}; }
.pt-health[data-health="none"] { color: ${t.mutedForeground}; font-weight: 400; }
.pt-rating { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; line-height: 16px; font-weight: 600; white-space: nowrap; }
.pt-rating[data-band="High"] { color: ${t.danger}; }
.pt-rating[data-band="Medium"] { color: ${t.foreground}; }
.pt-rating[data-band="Medium"] .pt-rating-icon { color: ${t.warning}; }
.pt-rating[data-band="Low"] { color: ${t.mutedForeground}; }
.pt-rating[data-band="none"] { color: ${t.mutedForeground}; font-weight: 400; }
.pt-rag { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; line-height: 16px; font-weight: 600; white-space: nowrap; }
.pt-rag[data-rag="Green"] { color: ${t.success}; }
.pt-rag[data-rag="Yellow"] { color: ${t.foreground}; }
.pt-rag[data-rag="Yellow"] .pt-rag-icon { color: ${t.warning}; }
.pt-rag[data-rag="Red"] { color: ${t.danger}; }
.pt-rag[data-rag="none"] { color: ${t.mutedForeground}; font-weight: 400; }
.pt-cell-row { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; }
.pt-count {
  display: inline-flex; align-items: center; justify-content: center;
  min-width: 20px; padding: 0 4px; border-radius: 999px;
  background: ${t.card}; border: 1px solid ${t.border};
  font-size: 12px; line-height: 16px; font-weight: 400; color: ${t.mutedForeground};
}
`;

/** The stylesheet, once per app root. A `<style>` applies document-wide, so surfaces the
 *  skins portal outside the root are styled too. */
export const AppStyles: React.FC = () =>
  React.createElement("style", { "data-pt": "" }, APP_CSS);

/** Joins class names, dropping the empty ones. */
export const cx = (...names: (string | false | null | undefined)[]): string =>
  names.filter(Boolean).join(" ");
