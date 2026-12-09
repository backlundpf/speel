// Plain data, no speel or Fluent imports: the web part, the offline fixture and the unit
// tests all call it.

/** The only CSS variables app styles read. */
export type TokenName =
  | "--background"
  | "--foreground"
  | "--card"
  | "--card-foreground"
  | "--muted"
  | "--muted-foreground"
  | "--border"
  | "--primary"
  | "--ring"
  | "--success"
  | "--warning"
  | "--danger";

/** What the bridge reads of a SharePoint / Fluent v8 theme. */
export interface ThemeLike {
  // `object`, not a record: Fluent's IPalette / ISemanticColors are interfaces, which carry
  // no index signature.
  palette?: object;
  semanticColors?: object;
}

/** Each token and where the Fluent skin takes it from. Warning is a fill and an icon
 *  colour only: `orangeLighter` is too light for text, which stays neutral. */
const BRIDGE: readonly [TokenName, "palette" | "semanticColors", string][] = [
  ["--background", "semanticColors", "bodyBackground"],
  ["--card", "semanticColors", "bodyBackground"],
  ["--foreground", "semanticColors", "bodyText"],
  ["--card-foreground", "semanticColors", "bodyText"],
  ["--muted", "palette", "neutralLighter"],
  ["--muted-foreground", "palette", "neutralSecondary"],
  ["--border", "palette", "neutralLight"],
  ["--primary", "palette", "themePrimary"],
  ["--ring", "palette", "themePrimary"],
  ["--danger", "semanticColors", "errorText"],
  ["--success", "palette", "green"],
  ["--warning", "palette", "orangeLighter"],
];

/**
 * The app's tokens for the Fluent skin, from the SharePoint theme (the web part's
 * `onThemeChanged`, so a section's theme variant is honoured). A value the theme lacks is
 * left out, so the stylesheet's fallback applies.
 */
export function themeTokens(
  theme: ThemeLike,
): Partial<Record<TokenName, string>> {
  const out: Partial<Record<TokenName, string>> = {};
  for (const [token, group, key] of BRIDGE) {
    const value = (theme[group] as Record<string, unknown> | undefined)?.[key];
    if (typeof value === "string" && value) out[token] = value;
  }
  return out;
}

/** Writes the tokens onto an element (and clears any the theme no longer has). */
export function applyThemeTokens(el: HTMLElement, theme: ThemeLike): void {
  const tokens = themeTokens(theme);
  for (const [token] of BRIDGE) {
    const value = tokens[token];
    if (value) el.style.setProperty(token, value);
    else el.style.removeProperty(token);
  }
}
