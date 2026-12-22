import { replacementSections } from "@shared/collateral-replacement";
import { act, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CollateralContent } from "../CollateralContent";
import { ChecklistPanel } from "./LegacyChecklistResetHarness";
import { ChecklistProvider } from "@/contexts/checklist-context";
import {
  LoanActivityProvider,
  useActivityPanel,
} from "@/contexts/loan-activity-context";
import { Toaster } from "@/components/ui/toaster";
import { applicationStore } from "@/lib/loan-application-store";

function ActivityState() {
  const { activityItems } = useActivityPanel();
  return (
    <div data-testid="activity-state">
      {activityItems.map((item) => (
        <div key={item.id} data-testid={`activity-state-${item.id}`}>
          {item.title}|{item.description}|{item.timestamp}|{item.date.toISOString()}
        </div>
      ))}
    </div>
  );
}

function renderCollateral(borrowers: { id: string; name: string }[] = []) {
  return render(
    <LoanActivityProvider>
      <ChecklistProvider>
        <CollateralContent loanNumber="246813579" borrowerName="Jordan Lee" borrowers={borrowers} />
        <ChecklistPanel onClose={() => undefined} />
        <ActivityState />
        <Toaster />
      </ChecklistProvider>
    </LoanActivityProvider>,
  );
}

function editAndSaveAddress(address = "100 Main Street") {
  fireEvent.click(screen.getByTestId("address-button-edit"));
  fireEvent.change(screen.getByTestId("input-address-1"), { target: { value: address } });
  fireEvent.click(screen.getByTestId("address-button-save"));
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("CollateralContent Subject Property workflow", () => {
  it("matches the page heading pattern and uses 40px field-grid spacing", () => {
    renderCollateral();
    expect(screen.getByRole("heading", { name: /^Collateral$/ })).toHaveClass("headline-200");
    for (const id of ["subject-property-field-grid", "evaluation-field-grid", "field-state-zip"]) {
      expect(screen.getByTestId(id)).toHaveStyle({ gap: "var(--roads-spacing-component-3xl)" });
    }
  });
  it("saves Appraiser Code next to Appraiser and supports reload and discard", () => {
    const sections = new Map<string, unknown>();
    vi.spyOn(applicationStore, "read").mockImplementation((key, initial) =>
      sections.has(key) ? sections.get(key) as typeof initial : initial);
    vi.spyOn(applicationStore, "write").mockImplementation((key, value) => { sections.set(key, value); });
    const view = renderCollateral();
    expect(screen.getByTestId("field-appraiser").nextElementSibling).toBe(screen.getByTestId("field-appraiser-code"));
    fireEvent.click(screen.getByTestId("value-button-edit"));
    expect(screen.getByTestId("input-appraiser-code")).toHaveValue("");
    fireEvent.change(screen.getByTestId("input-appraiser-code"), { target: { value: "001-AP" } });
    fireEvent.click(screen.getByTestId("value-button-save"));
    view.unmount();
    renderCollateral();
    expect(screen.getByTestId("field-appraiser-code")).toHaveTextContent("001-AP");
    fireEvent.click(screen.getByTestId("value-button-edit"));
    fireEvent.change(screen.getByTestId("input-appraiser-code"), { target: { value: "discard" } });
    fireEvent.click(screen.getByTestId("value-button-discard"));
    expect(screen.getByTestId("field-appraiser-code")).toHaveTextContent("001-AP");
  });
  it("shows Parcel Number after ZIP and supports saving, reloading, discarding and clearing", () => {
    const view = renderCollateral();
    const parcel = screen.getByTestId("field-parcel-number");
    const zip = screen.getAllByTestId("field-zip")[0];
    expect(zip.compareDocumentPosition(parcel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(screen.getByTestId("address-button-edit"));
    expect(screen.getByTestId("input-parcel-number")).toHaveValue("");
    fireEvent.change(screen.getByTestId("input-parcel-number"), { target: { value: "001-042-A" } });
    fireEvent.click(screen.getByTestId("address-button-save"));
    expect(screen.getByTestId("field-parcel-number")).toHaveTextContent("001-042-A");
    view.unmount();
    renderCollateral();
    expect(screen.getByTestId("field-parcel-number")).toHaveTextContent("001-042-A");
    fireEvent.click(screen.getByTestId("address-button-edit"));
    fireEvent.change(screen.getByTestId("input-parcel-number"), { target: { value: "discard this" } });
    fireEvent.click(screen.getByTestId("address-button-discard"));
    expect(screen.getByTestId("field-parcel-number")).toHaveTextContent("001-042-A");
    fireEvent.click(screen.getByTestId("address-button-edit"));
    fireEvent.change(screen.getByTestId("input-parcel-number"), { target: { value: "" } });
    fireEvent.click(screen.getByTestId("address-button-save"));
    expect(screen.getByTestId("field-parcel-number")).not.toHaveTextContent("001-042-A");
  });
  it("starts monthly costs blank and saves and discards them with Subject Property", () => {
    const view = renderCollateral();
    expect(screen.queryByTestId("input-monthly-property-taxes")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("address-button-edit"));
    expect(screen.getByTestId("input-monthly-property-taxes")).toHaveValue("");
    expect(screen.getByTestId("input-monthly-insurance")).toHaveValue("");
    fireEvent.change(screen.getByTestId("input-monthly-property-taxes"), { target: { value: "125.50" } });
    fireEvent.change(screen.getByTestId("input-monthly-insurance"), { target: { value: "0" } });
    fireEvent.click(screen.getByTestId("address-button-save"));
    view.unmount();
    renderCollateral();
    expect(screen.getByTestId("field-monthly-property-taxes")).toHaveTextContent("125.50");
    expect(screen.getByTestId("field-monthly-insurance")).toHaveTextContent("0");
    fireEvent.click(screen.getByTestId("address-button-edit"));
    fireEvent.change(screen.getByTestId("input-monthly-property-taxes"), { target: { value: "999" } });
    fireEvent.change(screen.getByTestId("input-monthly-insurance"), { target: { value: "100" } });
    fireEvent.click(screen.getByTestId("address-button-discard"));
    expect(screen.getByTestId("field-monthly-property-taxes")).toHaveTextContent("125.50");
    expect(screen.getByTestId("field-monthly-insurance")).toHaveTextContent("0");
    fireEvent.click(screen.getByTestId("address-button-edit"));
    fireEvent.change(screen.getByTestId("input-monthly-property-taxes"), { target: { value: "" } });
    fireEvent.change(screen.getByTestId("input-monthly-insurance"), { target: { value: "" } });
    fireEvent.click(screen.getByTestId("address-button-save"));
    fireEvent.click(screen.getByTestId("address-button-edit"));
    expect(screen.getByTestId("input-monthly-property-taxes")).toHaveValue("");
    expect(screen.getByTestId("input-monthly-insurance")).toHaveValue("");
  });

  it("populates owner choices from borrowers and saves the selection across remounts", () => {
    const borrowers = [{ id: "borrower-a", name: "Jordan Lee" }, { id: "borrower-b", name: "Casey Lee" }];
    const view = renderCollateral(borrowers);
    expect(screen.getByTestId("select-collateral-owner")).toBeDisabled();
    expect(screen.getByTestId("select-collateral-owner")).toHaveStyle({ height: "40px" });
    expect(screen.getByTestId("field-collateral-owner")).toHaveStyle({ width: "288px" });
    fireEvent.click(screen.getByTestId("select-collateral-owner"));
    expect(screen.queryAllByTestId(/^select-collateral-owner-option-/)).toHaveLength(0);
    fireEvent.click(screen.getByTestId("address-button-edit"));
    expect(screen.getByTestId("select-collateral-owner")).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Collateral Owner" }));
    fireEvent.click(screen.getByTestId("select-collateral-owner-option-borrower-b"));
    fireEvent.click(screen.getByTestId("address-button-save"));
    expect(screen.getByTestId("field-collateral-owner")).toHaveTextContent("Casey Lee");
    view.unmount();
    renderCollateral(borrowers);
    expect(screen.getByTestId("field-collateral-owner")).toHaveTextContent("Casey Lee");
    fireEvent.click(screen.getByTestId("address-button-edit"));
    fireEvent.click(screen.getByTestId("select-collateral-owner"));
    fireEvent.click(screen.getByTestId("select-collateral-owner-option-borrower-a"));
    fireEvent.click(screen.getByTestId("address-button-discard"));
    expect(screen.getByTestId("field-collateral-owner")).toHaveTextContent("Casey Lee");
  });

  it("selects several owners with checkboxes and summarizes them as the Figma states show", () => {
    const sections = new Map<string, unknown>();
    vi.spyOn(applicationStore, "read").mockImplementation((key, initial) =>
      sections.has(key) ? sections.get(key) as typeof initial : initial);
    vi.spyOn(applicationStore, "write").mockImplementation((key, value) => { sections.set(key, value); });
    const borrowers = [{ id: "borrower-a", name: "Jordan Lee" }, { id: "borrower-b", name: "Casey Lee" }];
    const view = renderCollateral(borrowers);
    fireEvent.click(screen.getByTestId("address-button-edit"));
    const field = screen.getByTestId("select-collateral-owner");
    expect(field).toHaveTextContent("Select owner(s)");
    fireEvent.click(field);
    fireEvent.click(within(screen.getByTestId("select-collateral-owner-option-borrower-b")).getByRole("checkbox"));
    // The menu stays open between choices.
    expect(screen.getByTestId("select-collateral-owner-menu")).toBeInTheDocument();
    expect(field).toHaveTextContent("Casey Lee");
    fireEvent.click(within(screen.getByTestId("select-collateral-owner-option-borrower-a")).getByRole("checkbox"));
    expect(field).toHaveTextContent("Collateral Owner / 2");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("select-collateral-owner-menu")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("address-button-save"));
    expect(screen.getByTestId("select-collateral-owner")).toBeDisabled();
    expect(screen.getByTestId("select-collateral-owner")).toHaveTextContent("Collateral Owner / 2");
    expect(sections.get("subject-property")).toMatchObject({
      collateralOwnerId: "borrower-a", collateralOwnerIds: ["borrower-a", "borrower-b"],
    });
    view.unmount();
    renderCollateral(borrowers);
    fireEvent.click(screen.getByTestId("address-button-edit"));
    fireEvent.click(screen.getByTestId("select-collateral-owner"));
    fireEvent.click(within(screen.getByTestId("select-collateral-owner-option-borrower-a")).getByRole("checkbox"));
    expect(screen.getByTestId("select-collateral-owner")).toHaveTextContent("Casey Lee");
    fireEvent.mouseDown(document.body);
    expect(screen.queryByTestId("select-collateral-owner-menu")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("address-button-discard"));
    expect(screen.getByTestId("select-collateral-owner")).toHaveTextContent("Collateral Owner / 2");
  });

  it("does not invent borrowers when the loan has none", () => {
    renderCollateral();
    fireEvent.click(screen.getByTestId("address-button-edit"));
    expect(screen.getByTestId("select-collateral-owner")).toHaveTextContent("No borrowers on this loan");
    fireEvent.click(screen.getByTestId("select-collateral-owner"));
    expect(screen.queryAllByTestId(/^select-collateral-owner-option-/)).toHaveLength(0);
  });

  it("keeps legacy saved addresses when no owner has been stored", () => {
    const loanId = window.location.pathname.match(/\/loans\/([^/]+)/)?.[1] ?? "prototype";
    localStorage.setItem(`loan-subject-property:${loanId}`, JSON.stringify({
      address1: "Existing property", address2: "", city: "Town", county: "County", state: "KY", zip: "40000",
    }));
    renderCollateral([{ id: "b", name: "A Borrower" }]);
    fireEvent.click(screen.getByTestId("address-button-edit"));
    expect(screen.getByTestId("input-address-1")).toHaveValue("Existing property");
    expect(screen.getByTestId("select-collateral-owner")).toHaveTextContent("Select owner(s)");
  });

  it("does not expose a reset control in the checklist or collateral panel", () => {
    renderCollateral();

    expect(screen.queryByTestId("button-reset-checklist")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Reset$/ })).not.toBeInTheDocument();
    expect(within(screen.getByTestId("checklist-panel")).queryByRole("button", { name: "Reset Demo" })).not.toBeInTheDocument();
  });

  it("starts Title Work and Appraisal Evaluation when the edited address is saved", () => {
    renderCollateral();

    editAndSaveAddress();

    for (const testId of [
      "checklist-task-title-work",
      "checklist-task-appraisal-evaluation",
    ]) {
      const task = screen.getByTestId(testId);
      expect(within(task).getByTestId("status-icon-in-progress")).toBeInTheDocument();
      fireEvent.click(within(task).getByRole("button"));
      const rows = within(task).getAllByTestId(/^action-row-/);
      expect(within(rows[0]).getByTestId("chip-in-progress")).toHaveTextContent("In Progress");
      expect(within(rows[1]).getByTestId("status-icon-not-started")).toBeInTheDocument();
    }
  });

  it("does not regress collateral actions that already advanced", () => {
    renderCollateral();
    editAndSaveAddress();

    fireEvent.click(screen.getByRole("button", { name: "Order Title" }));
    fireEvent.click(screen.getByRole("button", { name: "Order Evaluation" }));
    editAndSaveAddress("200 Oak Avenue");

    for (const testId of [
      "checklist-task-title-work",
      "checklist-task-appraisal-evaluation",
    ]) {
      const task = screen.getByTestId(testId);
      expect(task).toHaveTextContent("1 of 3 Complete");
      if (within(task).queryByTestId("action-timeline") === null) {
        fireEvent.click(within(task).getByRole("button"));
      }
      const rows = within(task).getAllByTestId(/^action-row-/);
      expect(within(rows[0]).getByTestId("chip-complete")).toHaveTextContent("Complete");
      expect(within(rows[1]).getByTestId("chip-in-progress")).toHaveTextContent("In Progress");
    }
  });

  it("adds the six requested activities with the action click timestamp", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-14T14:35:00"));
    renderCollateral();

    for (const buttonName of [
      "Order Title",
      "Submit Title",
      "Review Title",
      "Order Evaluation",
      "Complete Evaluation",
      "Deliver Evaluation",
    ]) {
      fireEvent.click(screen.getByRole("button", { name: buttonName }));
    }

    const expectedActivities = [
      ["title-work-requested", "Title Work Requested", "Title work requested"],
      ["title-work-submitted", "Title Work Submitted", "Title work submitted for review"],
      ["title-work-cleared", "Title Work Cleared", "Title work cleared"],
      [
        "appraisal-evaluation-ordered",
        "Appraisal Evaluation Ordered",
        "Appraisal evaluation ordered",
      ],
      [
        "appraisal-evaluation-complete",
        "Appraisal Evaluation Complete",
        "Appraisal evaluation complete",
      ],
      [
        "appraisal-evaluation-delivered",
        "Appraisal Evaluation Delivered",
        "Appraisal evaluation delivered to borrower",
      ],
    ];

    for (const [id, title, description] of expectedActivities) {
      const activity = screen.getByTestId(`activity-state-${id}`);
      expect(activity).toHaveTextContent(`${title}|${description}|September 14, 2026 at 2:35pm`);
      expect(activity).toHaveTextContent("2026-09-14T14:35:00.000Z");
    }

    const toast = screen.getByTestId("toast-information");
    expect(within(toast).getByText("Title Work")).toBeInTheDocument();
    expect(
      within(toast).getByText("Title Work cleared for Loan 246813579 | Jordan Lee"),
    ).toBeInTheDocument();
    expect(screen.getAllByTestId("toast-information")).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "Dismiss notification" }));
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.queryByTestId("toast-information")).not.toBeInTheDocument();
  });

  it("keeps the address and collateral tasks unchanged when Reset Demo is cancelled", () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    renderCollateral();
    editAndSaveAddress();

    fireEvent.click(screen.getByRole("button", { name: "Reset Demo" }));

    expect(screen.getByTestId("field-address-1")).toHaveTextContent("100 Main Street");
    expect(screen.getByTestId("checklist-task-title-work")).toHaveTextContent("0 of 3 Complete");
    expect(
      within(screen.getByTestId("checklist-task-title-work")).getByTestId(
        "status-icon-in-progress",
      ),
    ).toBeInTheDocument();
  });

  it("clears Subject Property and collateral task progress across remounts", () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const { unmount } = renderCollateral();
    editAndSaveAddress();
    fireEvent.click(screen.getByTestId("address-button-edit"));
    fireEvent.change(screen.getByTestId("input-monthly-property-taxes"), { target: { value: "125.50" } });
    fireEvent.change(screen.getByTestId("input-monthly-insurance"), { target: { value: "0" } });
    fireEvent.click(screen.getByTestId("address-button-save"));
    fireEvent.click(screen.getByRole("button", { name: "Order Title" }));
    expect(screen.getByTestId("activity-state-title-work-requested")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Reset Demo" }));

    expect(screen.getByTestId("field-address-1")).not.toHaveTextContent("100 Main Street");
    expect(screen.queryByTestId("input-address-1")).not.toBeInTheDocument();
    expect(screen.getByTestId("checklist-task-title-work")).toHaveTextContent("0 of 3 Complete");
    expect(screen.getByTestId("checklist-task-appraisal-evaluation")).toHaveTextContent(
      "0 of 3 Complete",
    );
    expect(screen.queryByTestId("activity-state-title-work-requested")).not.toBeInTheDocument();

    unmount();
    renderCollateral();

    fireEvent.click(screen.getByTestId("address-button-edit"));
    expect(screen.getByTestId("input-address-1")).toHaveValue("");
    expect(screen.getByTestId("input-monthly-property-taxes")).toHaveValue("");
    expect(screen.getByTestId("input-monthly-insurance")).toHaveValue("");
    fireEvent.change(screen.getByTestId("input-address-1"), {
      target: { value: "300 Pine Street" },
    });
    fireEvent.click(screen.getByTestId("address-button-save"));
    fireEvent.click(screen.getByRole("button", { name: "Order Title" }));
    expect(screen.getByTestId("activity-state-title-work-requested")).toBeInTheDocument();
  });
});

describe("Change collateral", () => {
  function setup() {
    const sections: Record<string, unknown> = {
      "subject-property": { address1: "Old property", address2: "", city: "", state: "", county: "", zip: "", parcel: "88", monthlyInsurance: "45", monthlyPropertyTaxes: "150", collateralOwnerId: "b", collateralOwnerIds: ["b"] },
      "appraisal-split": true,
      "evaluation-1": { estimatedValue: "200" }, "evaluation-2": { estimatedValue: "300" },
    };
    vi.spyOn(applicationStore, "read").mockImplementation((key, initial) => (sections[key] ?? initial) as typeof initial);
    const save = vi.spyOn(applicationStore, "replaceCollateral").mockImplementation(async data => {
      Object.assign(sections, replacementSections("test", data));
    });
    renderCollateral([{ id: "b", name: "Casey Lee" }]);
    fireEvent.click(screen.getByRole("button", { name: "Change collateral" }));
    return {save, sections};
  }
  it("closes the confirmation from the header without starting a replacement", () => {
    const { save } = setup();
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByText("Old property")).toBeVisible();
    expect(screen.getByText("Change collateral")).toBeEnabled();
    expect(save).not.toHaveBeenCalled();
  });

  it("leaves saved collateral alone on Cancel or Discard Changes", () => {
    const {save} = setup();
    const dialog = screen.getByRole("alertdialog", {name: "Confirm change"});
    expect(dialog).toHaveTextContent("Complete this action if you intend to replace the currently identified collateral with new collateral.");
    fireEvent.click(within(dialog).getByText("Cancel"));
    expect(screen.getByText("Old property")).toBeVisible();
    fireEvent.click(screen.getByTestId("tab-evaluation-2"));
    fireEvent.click(screen.getByText("Change collateral"));
    fireEvent.click(screen.getByText("Confirm"));
    expect(screen.queryByTestId("tab-evaluation-2")).toBeNull();
    for (const input of within(screen.getByTestId("subject-property-field-grid")).getAllByRole("textbox")) expect(input).toHaveValue("");
    expect(within(screen.getByTestId("evaluation-field-grid")).queryAllByRole("textbox")).toHaveLength(0);
    expect(screen.getByTestId("field-estimated-value")).not.toHaveTextContent(/200|300/);
    expect(screen.getByTestId("value-button-edit")).toBeDisabled();
    expect(screen.getByTestId("button-split-appraisal")).toBeDisabled();
    expect(screen.queryByTestId("value-button-save")).toBeNull();
    expect(screen.queryByTestId("value-button-discard")).toBeNull();
    expect(screen.getByTestId("select-collateral-owner")).toHaveTextContent("Select owner(s)");
    fireEvent.click(screen.getByTestId("select-collateral-owner"));
    expect(screen.getByText("Casey Lee")).toBeVisible();
    fireEvent.click(screen.getByTestId("address-button-discard"));
    expect(screen.getByText("Old property")).toBeVisible();
    expect(screen.getByTestId("select-collateral-owner")).toHaveTextContent("Casey Lee");
    expect(screen.getByTestId("field-estimated-value")).toHaveTextContent("300");
    fireEvent.click(screen.getByTestId("tab-evaluation-1"));
    expect(screen.getByTestId("field-estimated-value")).toHaveTextContent("200");
    expect(screen.getByTestId("value-button-edit")).toBeEnabled();
    expect(save).not.toHaveBeenCalled();
  });
  it("retains a failed draft and commits both sections together on retry", async () => {
    const {save, sections} = setup();
    fireEvent.click(screen.getByText("Confirm"));
    fireEvent.change(screen.getByTestId("input-address-1"), {target:{value:"New property"}});
    save.mockRejectedValueOnce(new Error("Save failed"));
    fireEvent.click(screen.getByTestId("address-button-save"));
    expect(await screen.findByText("Save failed")).toBeVisible();
    expect(screen.getByTestId("input-address-1")).toHaveValue("New property");
    expect(sections["appraisal-split"]).toBe(true);
    expect(screen.getByTestId("value-button-edit")).toBeDisabled();
    fireEvent.click(screen.getByTestId("address-button-save"));
    await waitFor(() => expect(screen.getByText("New property")).toBeVisible());
    expect(sections["evaluation-1"]).toMatchObject({estimatedValue: ""});
    fireEvent.click(screen.getByTestId("value-button-edit"));
    expect(screen.getByTestId("input-estimated-value")).toHaveValue("");
    expect(sections["subject-property"]).toMatchObject({collateralOwnerIds: [], collateralOwnerId: "", parcel: ""});
    expect(sections["appraisal-split"]).toBe(false);
    expect(sections["evaluation-2"]).toMatchObject({estimatedValue: ""});
  });
});
