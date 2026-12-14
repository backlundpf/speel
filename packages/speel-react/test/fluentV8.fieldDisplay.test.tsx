import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { getTheme } from "@fluentui/react";
import { V8FieldDisplay, V8TextInput } from "../src/fluent-v8/primitives.js";

/**
 * A display (view mode, read-only) shows a field's description as help text under its
 * content, as an input does (#99), and is described by it.
 */

const describedText = (el: HTMLElement): string =>
  (el.getAttribute("aria-describedby") ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" ");

describe("V8FieldDisplay description", () => {
  it("shows the description as help text and is described by it", () => {
    render(
      <V8FieldDisplay label="Donor" description="Who gave it">
        x
      </V8FieldDisplay>,
    );
    expect(screen.getByText("Who gave it")).toBeVisible();
    expect(describedText(screen.getByRole("group", { name: "Donor" }))).toBe(
      "Who gave it",
    );
  });

  it("renders no info button", () => {
    render(
      <V8FieldDisplay label="Donor" description="Who gave it">
        x
      </V8FieldDisplay>,
    );
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("an inline-named display shows and is described by it too", () => {
    render(
      <V8FieldDisplay ariaLabel="Donor" description="Who gave it">
        x
      </V8FieldDisplay>,
    );
    expect(screen.getByText("Who gave it")).toBeVisible();
    expect(describedText(screen.getByRole("group", { name: "Donor" }))).toBe(
      "Who gave it",
    );
  });
});

describe("V8FieldDisplay label", () => {
  it("reads as a label: 12px, regular weight, the theme's secondary text", () => {
    render(
      <>
        <V8FieldDisplay label="Donor">x</V8FieldDisplay>
        <V8TextInput label="Title" value="" onChange={() => {}} />
      </>,
    );
    const display = getComputedStyle(screen.getByText("Donor"));
    expect(display.fontSize).toBe("12px");
    expect(display.fontWeight).toBe("400");
    const want = document.createElement("span");
    want.style.color = getTheme().palette.neutralSecondary;
    expect(display.color).toBe(want.style.color);
    // An input's label is untouched.
    const input = getComputedStyle(screen.getByText("Title"));
    expect(input.fontSize).toBe("14px");
    expect(input.fontWeight).toBe("600");
  });
});
