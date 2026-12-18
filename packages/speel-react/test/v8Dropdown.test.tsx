import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { fluentV8Adapter } from "../src/fluent-v8/index.js";

describe("V8Dropdown", () => {
  it("exposes the full option label as the option title", () => {
    const longLabel =
      "A very long option label that does not fit in the control";
    render(
      <fluentV8Adapter.Dropdown
        value="a"
        onChange={() => undefined}
        options={[
          { key: "a", text: longLabel, data: "a" },
          { key: "b", text: "Short", data: "b" },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole("combobox"));
    expect(screen.getByRole("option", { name: longLabel })).toHaveAttribute(
      "title",
      longLabel,
    );
  });
});
