import { describe, it, expect, vi, afterEach } from "vitest";
import { Profiler } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { V8Dialog, V8Panel } from "../src/fluent-v8/primitives.js";

/**
 * Every modal and panel has an accessible name — its title, else `ariaLabel` (#97) —
 * and the panel's close button is named (#96).
 */

const noop = (): void => {};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("V8Dialog name", () => {
  it("modal is named by its title", () => {
    render(
      <V8Dialog open onOpenChange={noop} title="History">
        body
      </V8Dialog>,
    );
    expect(screen.getByRole("dialog", { name: "History" })).toBeInTheDocument();
  });

  it("untitled modal is named by ariaLabel", () => {
    render(
      <V8Dialog open onOpenChange={noop} ariaLabel="History">
        body
      </V8Dialog>,
    );
    expect(screen.getByRole("dialog", { name: "History" })).toBeInTheDocument();
  });

  it("title wins over ariaLabel", () => {
    render(
      <V8Dialog open onOpenChange={noop} title="History" ariaLabel="Other">
        body
      </V8Dialog>,
    );
    expect(screen.getByRole("dialog", { name: "History" })).toBeInTheDocument();
  });

  it("unnamed modal warns once in development", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { rerender } = render(
      <V8Dialog open onOpenChange={noop}>
        body
      </V8Dialog>,
    );
    rerender(
      <V8Dialog open onOpenChange={noop}>
        body again
      </V8Dialog>,
    );
    const ours = warn.mock.calls.filter((c) =>
      String(c[0]).includes("ariaLabel"),
    );
    expect(ours).toHaveLength(1);
  });
});

describe("V8Dialog unnamed warning in production", () => {
  it("stays silent when NODE_ENV is production", () => {
    vi.stubEnv("NODE_ENV", "production");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      render(
        <V8Dialog open onOpenChange={noop}>
          body
        </V8Dialog>,
      );
      expect(
        warn.mock.calls.filter((c) => String(c[0]).includes("ariaLabel")),
      ).toHaveLength(0);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("V8Panel name and close button", () => {
  it("panel is named by its title", () => {
    render(
      <V8Panel open onOpenChange={noop} title="Details">
        body
      </V8Panel>,
    );
    expect(screen.getByRole("dialog", { name: "Details" })).toBeInTheDocument();
  });

  it("untitled panel is named by ariaLabel", () => {
    render(
      <V8Panel open onOpenChange={noop} ariaLabel="Details">
        body
      </V8Panel>,
    );
    expect(screen.getByRole("dialog", { name: "Details" })).toBeInTheDocument();
  });

  it("panel close button is named", () => {
    render(
      <V8Panel open onOpenChange={noop} title="Details">
        body
      </V8Panel>,
    );
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
  });

  it("blocking panel has no close button", () => {
    render(
      <V8Panel open blocking onOpenChange={noop} title="Details">
        body
      </V8Panel>,
    );
    expect(
      screen.queryByRole("button", { name: "Close" }),
    ).not.toBeInTheDocument();
  });
});

describe("V8Dialog fullscreen toggle", () => {
  it("says whether the modal is fullscreen", () => {
    render(
      <V8Dialog open onOpenChange={noop} title="History">
        body
      </V8Dialog>,
    );
    const fs = screen.getByRole("button", { name: "Toggle fullscreen" });
    expect(fs.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(fs);
    expect(
      screen
        .getByRole("button", { name: "Toggle fullscreen" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });
});

describe("V8Dialog renders", () => {
  it("a parent re-render costs the modal one commit, not an extra one for its body ref", () => {
    let commits = 0;
    const tree = (n: number) => (
      <Profiler id="m" onRender={() => (commits += 1)}>
        <V8Dialog
          open
          onOpenChange={noop}
          title={`History${n > 99 ? "!" : ""}`}
        >
          body
        </V8Dialog>
      </Profiler>
    );
    const { rerender } = render(tree(0));
    commits = 0;
    rerender(tree(1));
    expect(commits).toBe(1);
  });
});
