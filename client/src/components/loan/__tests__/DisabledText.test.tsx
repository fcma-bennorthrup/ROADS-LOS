import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { colors } from "@/lib/design-tokens";
import { readFileSync } from "node:fs";
import { RoadsField, RoadsTextInput } from "../RoadsField";

it("keeps the Almanac disabled color consistent in both token sources", () => {
  expect(colors.text.disabled).toBe("#929a9b");
  const tokens = readFileSync("client/src/styles/design-tokens.css", "utf8");
  expect(tokens).toContain(`--roads-text-disabled: ${colors.text.disabled};`);
});

it("switches value color, not the field label, when entering edit mode", () => {
  const field = (editable: boolean) => <RoadsField label="Amount">
    <RoadsTextInput currency editable={editable} boxTestId="amount-box" value="200" onChange={() => {}} />
  </RoadsField>;
  const view = render(field(false));
  expect(screen.getByTestId("amount-box").style.color).toBe("var(--roads-text-disabled)");
  expect(screen.getByText("200").style.color).toBe("inherit");
  expect(screen.getByText("Amount").style.color).toBe("var(--roads-text-primary)");
  view.rerender(field(true));
  expect(screen.getByRole("textbox").style.color).toBe("var(--roads-text-primary)");
});

it("preserves reverse text for disabled primary buttons and active stages only", () => {
  const css = readFileSync("client/src/styles/disabled-text.css", "utf8");
  render(<>
    <style>{css}</style>
    <button disabled aria-disabled="true" className="roads-stage" style={{ color: "var(--roads-text-reverse)" }}><span>Active stage</span></button>
    <button disabled className="closing-documents-button-primary">Generate</button>
    <button aria-disabled="true" className="roads-primary-action"><span>Save</span></button>
    <button disabled className="pipeline-button pipeline-secondary">Cancel</button>
  </>);
  for (const name of ["Active stage", "Generate", "Save"]) {
    const button = screen.getByRole("button", { name });
    expect(getComputedStyle(button).color).toBe("var(--roads-text-reverse)");
    expect(getComputedStyle(screen.getByText(name)).color).not.toBe("var(--roads-text-disabled)");
  }
  expect(getComputedStyle(screen.getByText("Cancel")).color).toBe("var(--roads-text-disabled)");
});
