import { ecoaLevel } from "@/lib/deadline-colors";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sectionSchemas } from "@shared/loan-contract";
import type { LoanApplication } from "@shared/loan-application";
import { LoanDeadlineCards } from "../LoanDeadlineCards";
import { LoanDemoControls } from "../../LoanDemoControls";
import { LoanCircumstanceViewer } from "../LoanCircumstanceViewer";

const store = vi.hoisted(() => ({document: null as LoanApplication | null, write: vi.fn(), flush: vi.fn()}));
vi.mock("@/lib/loan-application-store", () => ({ applicationStore: store }));
vi.mock("@/contexts/loan-application-context", () => ({ useApplicationStatus: () => store, useLoanEditing: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ toast: vi.fn() }));
function setup() {
  const triggeredAt = new Date(2026, 11, 21, 12).toISOString();
  const app = { loan: { id: "test" }, generation: 1, sections: {}, businessRules: {
    ecoa: { triggeredAt, status: "required" }, trid: { triggeredAt, status: "required" },
  }} as unknown as LoanApplication;
  store.document = app;
  store.write.mockImplementation((key, value) => { app.sections[key] = sectionSchemas[key].parse(value); });
  return app;
}
afterEach(() => { cleanup(); vi.useRealTimers(); vi.clearAllMocks(); });
describe("Loan deadline cards", () => {
  it.each([
    [0, "discovery", "discovery"], [1, "discovery", "warning"], [2, "discovery", "warning"],
    [3, "discovery", "error"], [22, "discovery", "error"], [23, "warning", "error"],
    [26, "warning", "error"], [27, "error", "error"], [30, "error", "error"],
  ] as const)("applies the deadline colors after %i days", (elapsed, ecoa, trid) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 21 + elapsed, 12));
    render(<LoanDeadlineCards app={setup()} showEcoa showTrid />);
    for (const [name, tone] of [["ECOA", ecoa], ["TRID", trid]]) {
      const banner = screen.getByLabelText(name);
      expect(banner.style.backgroundColor).toBe(`var(--roads-bg-${tone}-subtle)`);
      expect(banner.querySelector("svg")).toHaveAttribute("stroke",
        tone === "discovery" ? "var(--roads-bg-discovery)" : `var(--roads-text-${tone})`);
    }
  });
  it("reserves neutral for NOIA", () => expect(ecoaLevel("NOIA")).toBe("neutral"));
  it("holds independent day choices across midnight and reopening until Automatic", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 21, 23, 59, 59));
    const app = setup();
    const original = JSON.stringify(app.businessRules);
    const cards = () => <LoanDeadlineCards app={app} showEcoa showTrid />;
    const view = render(cards());
    const choose = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), {target: {value}});
    choose("Set ECOA days remaining", "3");
    choose("Set TRID day", "0");
    view.rerender(cards());
    expect(screen.getByText("Decision needed by Dec 24, 2026")).toBeVisible();
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByText("3 ECOA days remaining")).toBeVisible();
    expect(screen.getByText("TRID day 0")).toBeVisible();
    choose("Set TRID day", "4");
    view.unmount();
    const reopened = render(cards());
    expect(screen.getByText("TRID day 4")).toBeVisible();
    expect(screen.getByText("Decision needed by Dec 25, 2026")).toBeVisible();
    choose("Set TRID day", "");
    choose("Set ECOA days remaining", "");
    reopened.rerender(cards());
    expect(screen.getByText("TRID day 1")).toBeVisible();
    expect(screen.getByText("29 ECOA days remaining")).toBeVisible();
    expect(JSON.stringify(app.businessRules)).toBe(original);
  });
  it.each(["ecoa-fixed-day", "trid-fixed-day"])("validates %s", key => {
    for (const value of [0, 30, null]) expect(sectionSchemas[key].safeParse(value).success).toBe(true);
    for (const value of [-1, 31, 0.5, "2"]) expect(sectionSchemas[key].safeParse(value).success).toBe(false);
  });
  it("shows only one text action per deadline", () => {
    render(<LoanDeadlineCards app={setup()} showEcoa showTrid />);
    expect(screen.getAllByRole("button").map(button => button.textContent)).toEqual([
      "Generate NOIA", "Change of Circumstance Reason",
    ]);
  });
  it("updates both clocks at local midnight and keeps the due date fixed", () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 21, 23, 59, 59));
    render(<LoanDeadlineCards app={setup()} showEcoa showTrid />);
    expect(screen.getByText("30 ECOA days remaining")).toBeVisible();
    expect(screen.getByText("TRID day 0")).toBeVisible();
    expect(screen.getByText("Generate NOIA")).toBeDisabled();
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByText("29 ECOA days remaining")).toBeVisible();
    expect(screen.getByText("TRID day 1")).toBeVisible();
    expect(screen.getByText("Decision needed by Jan 20, 2027")).toBeVisible();
  });
  it("changes only the card wording from admin", async () => {
    const app = setup();
    const tree = () => <><LoanDemoControls /><LoanDeadlineCards app={app} showEcoa={false} showTrid /></>;
    const view = render(tree());
    expect(screen.getByText("Redisclose Loan Estimate")).toBeVisible();
    await act(async () => fireEvent.click(screen.getByLabelText("Closing Disclosure")));
    view.rerender(tree());
    expect(screen.getByText("Redisclose Closing Disclosure")).toBeVisible();
    expect(app.sections).toEqual({"trid-card-document": "cd"});
    expect(sectionSchemas["trid-card-document"].safeParse("other").success).toBe(false);
  });
  it("appends a standalone entry, preserving pending fees and earlier records", async () => {
    const app = setup();
    const pending = [{ id: "f", fee: "Appraisal Fee", leAmount: "5", cdAmount: "5", methodOfPayment: "Cash", paidBy: "Buyer" }];
    const old = {id: "old", savedAt: new Date().toISOString(), reason: "new-information", context: "Previous", changes: []};
    app.sections["fee-circumstances"] = {pending, records:[old]};
    const view = render(<LoanDeadlineCards app={app} showEcoa showTrid />);
    fireEvent.click(screen.getByText("Change of Circumstance Reason"));
    expect(screen.getByLabelText("Context")).toHaveValue("");
    fireEvent.click(screen.getByLabelText("Reason"));
    fireEvent.click(screen.getByText("Extraordinary event"));
    fireEvent.change(screen.getByLabelText("Context"), {target:{value:"Example event"}});
    fireEvent.click(screen.getByTestId("button-save-change-circumstance"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(store.write).toHaveBeenCalledTimes(1);
    expect(app.sections["fee-circumstances"]).toMatchObject({pending, records:[old, {context:"Example event",changes:[]}]});
    view.rerender(<LoanCircumstanceViewer onClose={vi.fn()} />);
    expect(screen.getByLabelText("Context")).toHaveValue("Example event");
  });
});
