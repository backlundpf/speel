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
`;
