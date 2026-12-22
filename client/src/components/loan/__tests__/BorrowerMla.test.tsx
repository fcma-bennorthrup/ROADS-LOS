import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { BorrowerInformationContent } from "../BorrowerInformationContent";
import { applicationStore } from "@/lib/loan-application-store";
import type { LoanApplication } from "@shared/loan-application";
import { sectionSchemas } from "@shared/loan-contract";

vi.mock("../borrower-presentation/DeclarationsSection", () => ({ DeclarationsSection: () => null }));
vi.mock("../borrower-presentation/MilitarySection", () => ({ MilitarySection: () => null }));
vi.mock("../borrower-presentation/DemographicSection", () => ({ DemographicSection: () => null }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("saves military and farming fields independently without exposing or changing MLA", async () => {
  const document = {
    loan: { id: "mla-test" }, borrowers: [{}, {}],
    sections: { "borrower-primary": { firstName: "Test", lastName: "One", mla: true },
      "borrower-secondary": { firstName: "Test", lastName: "Two" } },
    generation: 0, revision: 0, mode: "blend",
  } as unknown as LoanApplication;
  applicationStore.install(document);
  vi.stubGlobal("fetch", vi.fn(async (_url: string, options: RequestInit) => {
    const { section, value } = JSON.parse(String(options.body));
    expect(sectionSchemas[section].safeParse(value).success).toBe(true);
    document.sections[section] = value;
    document.revision++;
    return new Response(JSON.stringify(document));
  }));
  const view = render(<BorrowerInformationContent />);
  const click = (id: string) => fireEvent.click(screen.getByTestId(id));
  const choose = (field: string, option: string) => {
    click(`select-${field}`);
    fireEvent.click(screen.getByRole("button", { name: option }));
  };
  expect(screen.queryByText("MLA")).toBeNull();
  expect(screen.getByTestId("field-military-status-code")).not.toHaveTextContent("Active Duty");
  click("borrower-info-button-edit");
  expect(screen.queryByTestId("checkbox-mla")).toBeNull();
  choose("military-status-code", "Yes - Active Duty");
  fireEvent.change(screen.getByLabelText("Military Status Report Date"), {target:{value:"2026-12-22"}});
  click("select-sic");
  const search = screen.getByLabelText(/Search Standard Industry/);
  expect(search).toHaveFocus();
  fireEvent.change(search, {target:{value:"xyz"}});
  expect(screen.getByText("No results")).toBeVisible();
  fireEvent.change(search, {target:{value:"Co"}});
  expect(screen.queryByText("Rural Home Loans")).toBeNull();
  expect(screen.getByText("Cotton Ginning")).toBeVisible();
  fireEvent.keyDown(search, {key:"Enter"});
  expect(screen.getByTestId("select-sic")).toHaveTextContent("Corn");
  choose("owner-operation", "Rural Home");
  fireEvent.change(screen.getByLabelText("Year Began Farming"), {target:{value:"2012"}});
  click("borrower-info-button-save");
  await act(() => applicationStore.flush());
  expect(document.sections["borrower-primary"]).toMatchObject({mla:true, sic:"Corn", militaryStatusCode:"active",
    militaryStatusReportDate:"2026-12-22", ownerOperation:"Rural Home", yearBeganFarming:"2012"});
  click("tab-borrower-jane");
  expect(screen.queryByText("Corn")).toBeNull();
  click("borrower-info-button-edit");
  choose("sic", "Cotton Ginning");
  click("borrower-info-button-discard");
  expect(screen.queryByText("Cotton Ginning")).toBeNull();
  click("borrower-info-button-edit");
  choose("military-status-code", "No - Not Active Duty");
  choose("sic", "Rural Home Loans");
  click("borrower-info-button-save");
  await act(() => applicationStore.flush());
  view.unmount();
  applicationStore.install(JSON.parse(JSON.stringify(document)));
  render(<BorrowerInformationContent />);
  for (const value of ["Yes - Active Duty", "12/22/2026", "Corn", "Rural Home", "2012"]) {
    expect(screen.getByText(value)).toBeVisible();
  }
  click("tab-borrower-jane");
  expect(screen.getByText("No - Not Active Duty")).toBeVisible();
  expect(screen.getByText("Rural Home Loans")).toBeVisible();
  expect(screen.queryByText("2012")).toBeNull();
});
