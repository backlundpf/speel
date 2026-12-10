// The print window's one stylesheet: black on white, A4 portrait, in print units. Nothing of
// the app's skins reaches the window, so it looks the same whichever skin opened it.
export const PRINT_CSS = `
@page { size: A4 portrait; margin: 16mm; }
html { background: #fff; color: #000; }
body {
  margin: 0; padding: 16px;
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  font-size: 10.5pt; line-height: 1.4;
}
@media print { body { padding: 0; } }

.rp-toolbar {
  display: flex; align-items: center; gap: 12px;
  margin: 0 0 16px; padding: 8px 12px;
  border: 0.5pt solid #000;
}
.rp-toolbar button { font: inherit; padding: 4px 12px; cursor: pointer; }
@media print { .rp-toolbar { display: none; } }

h1, h2, h3 { margin: 0 0 8pt; line-height: 1.2; }
h1 { font-size: 20pt; }
h2 { font-size: 15pt; }
h3 { font-size: 12.5pt; }
p { margin: 0 0 6pt; }

.rp-cover { margin-bottom: 16pt; }
.rp-section { margin-top: 16pt; }
.rp-project { margin-top: 12pt; }
/* A new page before each section but the first (it follows the cover), and before each
   project page but the first (it follows the section 3 heading). */
.rp-section + .rp-section, .rp-project + .rp-project { break-before: page; }
/* On screen, a rule where a page will break. */
@media screen {
  .rp-section + .rp-section, .rp-project + .rp-project {
    margin-top: 24pt; padding-top: 16pt; border-top: 1px dashed #888;
  }
}
@media print {
  .rp-section + .rp-section, .rp-project + .rp-project { margin-top: 0; }
}
.rp-facts { font-weight: 600; }
.rp-project dl { margin: 0; }
.rp-project dt { font-weight: 600; margin-top: 8pt; }
.rp-project dd { margin: 2pt 0 0; white-space: pre-wrap; }

.rp-table { width: 100%; border-collapse: collapse; font-size: 9pt; }
.rp-table th, .rp-table td {
  text-align: left; vertical-align: top; padding: 3pt 4pt;
  border-bottom: 0.5pt solid #000;
}
.rp-table thead th { border-bottom-width: 1pt; }
.rp-table .rp-num { text-align: right; }
.rp-table .rp-nowrap { white-space: nowrap; }
.rp-counts { width: auto; min-width: 50%; }
/* Headers repeat on every printed page; a row never splits across two. */
thead { display: table-header-group; }
tr { break-inside: avoid; }
.rp-empty { font-style: italic; }

/* Fixed, so Chromium repeats it on every printed page; behind the text. */
.rp-watermark {
  position: fixed; top: 45%; left: 0; right: 0; margin: 0; z-index: -1;
  text-align: center; transform: rotate(-30deg);
  font-size: 48pt; font-weight: 600; color: #e0e0e0;
  pointer-events: none; user-select: none;
  /* Chromium darkens light text on paper; the watermark stays light. */
  print-color-adjust: exact; -webkit-print-color-adjust: exact;
}
`;
