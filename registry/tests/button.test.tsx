import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { shadcnAdapter } from "@/speel-shadcn/adapter";

const B = shadcnAdapter.Button;

describe("shadcn Button tooltip anchoring", () => {
  it("lets a tooltip-wrapped button fill its trigger", () => {
    render(<B text="Submit" tooltip="Sends it" />);
    expect(screen.getByRole("button", { name: "Submit" }).className).toContain(
      "w-full",
    );
  });

  it("leaves a button without a tooltip its own width", () => {
    render(<B text="Submit" />);
    expect(
      screen.getByRole("button", { name: "Submit" }).className,
    ).not.toContain("w-full");
  });

  it("renders the label as the button's own text", () => {
    render(<B text="Submit" />);
    const button = screen.getByRole("button", { name: "Submit" });
    expect(button.children).toHaveLength(0);
    expect(button.textContent).toBe("Submit");
  });
});

describe("shadcn Button icon", () => {
  it("renders iconName before the text, hidden from assistive tech", () => {
    render(<B text="Collapse all" iconName="CollapseContent" />);
    const button = screen.getByRole("button", { name: "Collapse all" });
    const svg = button.querySelector("svg")!;
    expect(svg).not.toBeNull();
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(button.firstElementChild).toBe(svg);
  });

  it("maps the expand/collapse-all icons", () => {
    render(<B text="Expand all" iconName="ExploreContent" />);
    expect(
      screen.getByRole("button", { name: "Expand all" }).querySelector("svg"),
    ).not.toBeNull();
  });
});

describe("shadcn Button id", () => {
  it("reaches the button element, with or without a tooltip", () => {
    render(
      <>
        <shadcnAdapter.Button text="Plain" id="b1" />
        <shadcnAdapter.Button text="Tipped" id="b2" tooltip="Hint" />
      </>,
    );
    expect(screen.getByRole("button", { name: "Plain" })).toHaveAttribute(
      "id",
      "b1",
    );
    expect(screen.getByRole("button", { name: "Tipped" })).toHaveAttribute(
      "id",
      "b2",
    );
  });
});

describe("shadcn Button ariaCurrent", () => {
  it("marks the current item of a set, such as the open screen in a nav", () => {
    render(<B text="Projects" ariaCurrent="page" />);
    expect(
      screen
        .getByRole("button", { name: "Projects" })
        .getAttribute("aria-current"),
    ).toBe("page");
  });

  it("leaves the attribute off when not given", () => {
    render(<B text="Risks" />);
    expect(
      screen
        .getByRole("button", { name: "Risks" })
        .hasAttribute("aria-current"),
    ).toBe(false);
  });
});

describe("shadcn IconButton toggled", () => {
  const IB = shadcnAdapter.IconButton;
  it("a toggle says pressed, and says not pressed when off", () => {
    const { rerender } = render(<IB iconName="Pin" title="Pin" toggled />);
    const b = screen.getByRole("button", { name: "Pin" });
    expect(b.getAttribute("aria-pressed")).toBe("true");
    rerender(<IB iconName="Pin" title="Pin" toggled={false} />);
    expect(b.getAttribute("aria-pressed")).toBe("false");
  });

  it("a plain button claims no pressed state", () => {
    render(<IB iconName="Pin" title="Pin" />);
    expect(
      screen.getByRole("button", { name: "Pin" }).hasAttribute("aria-pressed"),
    ).toBe(false);
  });

  it("an open disclosure looks active and says expanded, not pressed", () => {
    render(<IB iconName="Filter" title="Filter" ariaExpanded />);
    const b = screen.getByRole("button", { name: "Filter" });
    expect(b.getAttribute("aria-expanded")).toBe("true");
    expect(b.hasAttribute("aria-pressed")).toBe(false);
    expect(b.className.split(/\s+/)).toContain("bg-accent");
  });
});
