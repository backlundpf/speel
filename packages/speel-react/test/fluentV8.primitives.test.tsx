import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { getTheme } from "@fluentui/react";
import {
  V8Button,
  V8Checkbox,
  V8Combobox,
  V8Dropdown,
  V8IconButton,
  V8Table,
} from "../src/fluent-v8/primitives.js";

const opts = [
  { key: "a", text: "Alpha", data: "a" },
  { key: "b", text: "Beta", data: "b" },
];

describe("V8Checkbox", () => {
  it("is named by ariaLabel when it has no visible label", () => {
    render(
      <V8Checkbox
        ariaLabel="Select row 3"
        checked={false}
        onChange={vi.fn()}
      />,
    );
    expect(
      screen.getByRole("checkbox", { name: "Select row 3" }),
    ).toBeInTheDocument();
  });

  it("shows the mixed state, and a click on it reports checked", () => {
    const onChange = vi.fn();
    render(
      <V8Checkbox
        ariaLabel="Select all"
        checked={false}
        indeterminate
        onChange={onChange}
      />,
    );
    const box = screen.getByRole("checkbox", { name: "Select all" });
    expect(box).toBePartiallyChecked();
    fireEvent.click(box);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("is a plain two-state box without indeterminate", () => {
    render(
      <V8Checkbox ariaLabel="Select row" checked={false} onChange={vi.fn()} />,
    );
    expect(screen.getByRole("checkbox")).not.toBePartiallyChecked();
  });
});

describe("V8Button tooltip", () => {
  it("describes the button with its tooltip, even while disabled", () => {
    render(<V8Button text="Bulk edit" disabled tooltip="Tick rows first" />);
    const button = screen.getByRole("button", { name: "Bulk edit" });
    expect(button).toHaveAccessibleDescription("Tick rows first");
  });

  it("shows the tooltip on hover while disabled, and still ignores clicks", async () => {
    const onClick = vi.fn();
    render(
      <V8Button
        text="Bulk edit"
        disabled
        tooltip="Tick rows first"
        onClick={onClick}
      />,
    );
    const button = screen.getByRole("button", { name: "Bulk edit" });
    // A disabled tooltip button stays focusable and hoverable: aria-disabled, not
    // the native attribute that swallows pointer events.
    expect(button).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
    fireEvent.mouseEnter(button.parentElement!);
    // The always-present hidden description, then the callout once the hover lands.
    expect(screen.getAllByText("Tick rows first")).toHaveLength(1);
    await waitFor(
      () => expect(screen.getAllByText("Tick rows first")).toHaveLength(2),
      { timeout: 2000 },
    );
  });

  it("renders the bare button without a tooltip", () => {
    render(<V8Button text="Save" disabled />);
    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toBeDisabled();
    expect(button).not.toHaveAttribute("aria-describedby");
  });
});

describe("V8Button tooltip anchoring", () => {
  it("makes the tooltip host inline-block and the button fill it", () => {
    const { container } = render(<V8Button text="Submit" tooltip="Sends it" />);
    const host = container.firstElementChild as HTMLElement;
    expect(host.className).toContain("ms-TooltipHost");
    expect(getComputedStyle(host).display).toBe("inline-block");
    const button = screen.getByRole("button", { name: "Submit" });
    expect(getComputedStyle(button).width).toBe("100%");
  });

  it("keeps a danger button's red fill while it fills the host", () => {
    render(
      <V8Button text="Delete" appearance="danger" tooltip="Gone for good" />,
    );
    const button = screen.getByRole("button", { name: "Delete" });
    const cs = getComputedStyle(button);
    expect(cs.width).toBe("100%");
    expect(cs.backgroundColor).toBe("rgb(164, 38, 44)"); // the default theme's redDark
  });

  it("leaves a button without a tooltip its natural width", () => {
    render(<V8Button text="Submit" />);
    const button = screen.getByRole("button", { name: "Submit" });
    expect(getComputedStyle(button).width).not.toBe("100%");
  });
});

describe("placeholder", () => {
  it("shows a Dropdown's placeholder while nothing is picked", () => {
    render(
      <V8Dropdown
        ariaLabel="Offices"
        value={[]}
        onChange={vi.fn()}
        options={opts}
        multiselect
        placeholder="None = all"
      />,
    );
    expect(screen.getByText("None = all")).toBeInTheDocument();
  });

  it("shows a single Dropdown's placeholder too", () => {
    render(
      <V8Dropdown
        ariaLabel="Office"
        value={undefined}
        onChange={vi.fn()}
        options={opts}
        placeholder="Pick one"
      />,
    );
    expect(screen.getByText("Pick one")).toBeInTheDocument();
  });

  it("puts a Combobox's placeholder on its input", () => {
    render(
      <V8Combobox
        label="Office"
        value={[]}
        onChange={vi.fn()}
        onResolveSuggestions={async () => []}
        placeholder="Any office"
      />,
    );
    expect(screen.getByRole("combobox")).toHaveAttribute(
      "placeholder",
      "Any office",
    );
  });
});

describe("V8Button ariaCurrent", () => {
  it("marks the current item of a set, such as the open screen in a nav", () => {
    render(<V8Button text="Projects" ariaCurrent="page" />);
    expect(
      screen
        .getByRole("button", { name: "Projects" })
        .getAttribute("aria-current"),
    ).toBe("page");
  });

  it("leaves the attribute off when not given", () => {
    render(<V8Button text="Risks" />);
    expect(
      screen
        .getByRole("button", { name: "Risks" })
        .hasAttribute("aria-current"),
    ).toBe(false);
  });
});

describe("V8IconButton toggled", () => {
  it("a toggle says pressed, and says not pressed when off", () => {
    const { rerender } = render(
      <V8IconButton iconName="Pin" title="Pin" toggled />,
    );
    const b = screen.getByRole("button", { name: "Pin" });
    expect(b.getAttribute("aria-pressed")).toBe("true");
    rerender(<V8IconButton iconName="Pin" title="Pin" toggled={false} />);
    expect(b.getAttribute("aria-pressed")).toBe("false");
  });

  it("a plain button claims no pressed state", () => {
    render(<V8IconButton iconName="Pin" title="Pin" />);
    expect(
      screen.getByRole("button", { name: "Pin" }).hasAttribute("aria-pressed"),
    ).toBe(false);
  });

  it("a disclosure says expanded, not pressed", () => {
    render(<V8IconButton iconName="Filter" title="Filter" ariaExpanded />);
    const b = screen.getByRole("button", { name: "Filter" });
    expect(b.getAttribute("aria-expanded")).toBe("true");
    expect(b.hasAttribute("aria-pressed")).toBe(false);
  });
});

describe("V8Table header filter", () => {
  const table = (active: boolean): JSX.Element => (
    <V8Table
      columns={[
        {
          key: "name",
          header: "Name",
          render: (r) => (r as { name: string }).name,
          headerFilter: { active, content: <span>filter body</span> },
        },
      ]}
      items={[{ name: "A" }]}
      getRowKey={(r) => (r as { name: string }).name}
      containerWidth={400}
    />
  );

  it("is a disclosure: says expanded, never pressed", () => {
    render(table(false));
    const b = screen.getByRole("button", { name: "Filter Name" });
    expect(b.getAttribute("aria-expanded")).toBe("false");
    expect(b.hasAttribute("aria-pressed")).toBe(false);
    fireEvent.click(b);
    const open = screen.getByRole("button", { name: "Filter Name" });
    expect(open.getAttribute("aria-expanded")).toBe("true");
    expect(open.hasAttribute("aria-pressed")).toBe(false);
  });

  it("looks active while a filter is set, still without a pressed state", () => {
    render(table(true));
    const b = screen.getByRole("button", { name: "Filter Name" });
    expect(b.className).toContain("is-checked");
    expect(b.hasAttribute("aria-pressed")).toBe(false);
  });
});

describe("V8Table row intent", () => {
  it("paints an intent row and leaves a normal row alone", () => {
    render(
      <V8Table
        columns={[
          { key: "n", header: "N", render: (r) => (r as { n: string }).n },
        ]}
        items={[{ n: "bad" }, { n: "ok" }]}
        getRowKey={(r) => (r as { n: string }).n}
        getRowIntent={(r) =>
          (r as { n: string }).n === "bad" ? "error" : undefined
        }
        containerWidth={400}
      />,
    );
    const row = (t: string) =>
      screen.getByText(t).closest('[data-automationid="DetailsRow"]')!;
    const want = document.createElement("div");
    want.style.background = getTheme().semanticColors.errorBackground;
    expect(getComputedStyle(row("bad")).backgroundColor).toBe(
      want.style.backgroundColor,
    );
    expect(getComputedStyle(row("ok")).backgroundColor).not.toBe(
      want.style.backgroundColor,
    );
  });
});
