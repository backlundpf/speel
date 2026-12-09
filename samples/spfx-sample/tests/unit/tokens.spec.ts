import { test, expect } from "@playwright/test";
import { themeTokens } from "../../src/app/shared/tokens";

const theme = {
  palette: {
    neutralLighter: "#f3f2f1",
    neutralSecondary: "#605e5c",
    neutralLight: "#edebe9",
    themePrimary: "#03787c",
    green: "#107c10",
    orangeLighter: "#ff8c00",
  },
  semanticColors: {
    bodyBackground: "#ffffff",
    bodyText: "#323130",
    errorText: "#a4262c",
  },
};

test("the SharePoint theme maps onto the app's tokens", () => {
  expect(themeTokens(theme)).toEqual({
    "--background": "#ffffff",
    "--card": "#ffffff",
    "--foreground": "#323130",
    "--card-foreground": "#323130",
    "--muted": "#f3f2f1",
    "--muted-foreground": "#605e5c",
    "--border": "#edebe9",
    "--primary": "#03787c",
    "--ring": "#03787c",
    "--danger": "#a4262c",
    "--success": "#107c10",
    "--warning": "#ff8c00",
  });
});

test("a value the theme does not have is left out, never written as undefined", () => {
  const tokens = themeTokens({
    palette: { themePrimary: "#0078d4" },
    semanticColors: {},
  });
  expect(tokens).toEqual({ "--primary": "#0078d4", "--ring": "#0078d4" });
});
