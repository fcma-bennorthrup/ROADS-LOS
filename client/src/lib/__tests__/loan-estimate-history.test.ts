import { describe, expect, it } from "vitest";
import {
  appendLoanEstimate, deliverNewestLoanEstimate, loanEstimateRecords, sortLoanEstimates,
} from "../loan-estimate-history";

describe("Loan Estimate history", () => {
  const first = new Date("2026-11-30T16:10:00Z");
  const second = new Date("2026-11-30T16:20:00Z");

  it("appends generations and marks only the newest undelivered one as delivered by Blend", () => {
    const records = appendLoanEstimate(appendLoanEstimate([], first, "a"), second, "b");
    const delivered = deliverNewestLoanEstimate(records, new Date("2026-11-30T16:30:00Z"));
    expect(delivered.find(r => r.id === "a")).toMatchObject({ deliveredAt: null, deliveryMethod: null });
    expect(delivered.find(r => r.id === "b")).toMatchObject({
      deliveredAt: "2026-11-30T16:30:00.000Z", deliveryMethod: "Blend",
    });
    expect(deliverNewestLoanEstimate(delivered, new Date())).toEqual(delivered);
    expect(sortLoanEstimates(delivered, "desc").map(r => r.id)).toEqual(["b", "a"]);
  });

  it("ignores malformed saved values", () => {
    expect(loanEstimateRecords("bad")).toEqual([]);
    expect(loanEstimateRecords([{ id: "x", generatedAt: "not a date", deliveredAt: null, deliveryMethod: null }, null]))
      .toEqual([]);
  });
});
