/** Simulated Loan Estimate generations saved with the loan; no document is produced. */
export const LOAN_ESTIMATE_HISTORY_KEY = "loan-estimate-history";
export const LOAN_ESTIMATE_DELIVERY_METHOD = "Blend";

export interface LoanEstimateRecord {
  id: string;
  generatedAt: string;
  deliveredAt: string | null;
  deliveryMethod: string | null;
}

/** Local "MM/DD/YYYY hh:mm AM" display, shared with the disclosure status text. */
export function formatDocumentTimestamp(value?: string): string {
  const now = value ? new Date(value) : new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const year = now.getFullYear();
  let hours = now.getHours();
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12;
  if (hours === 0) hours = 12;
  const minutes = String(now.getMinutes()).padStart(2, "0");
  return `${month}/${day}/${year} ${String(hours).padStart(2, "0")}:${minutes} ${ampm}`;
}

function isRecord(value: unknown): value is LoanEstimateRecord {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return typeof record.id === "string" && typeof record.generatedAt === "string" &&
    !Number.isNaN(Date.parse(record.generatedAt)) &&
    (record.deliveredAt === null || typeof record.deliveredAt === "string") &&
    (record.deliveryMethod === null || typeof record.deliveryMethod === "string");
}

/** Saved values are loan data from the server; ignore malformed entries rather than crash the tab. */
export function loanEstimateRecords(value: unknown): LoanEstimateRecord[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

export function sortLoanEstimates(records: readonly LoanEstimateRecord[], direction: "asc" | "desc") {
  const sign = direction === "desc" ? -1 : 1;
  return [...records].sort((a, b) => sign * (Date.parse(a.generatedAt) - Date.parse(b.generatedAt)));
}

export function newestLoanEstimate(records: readonly LoanEstimateRecord[]) {
  return sortLoanEstimates(records, "desc")[0];
}

export function appendLoanEstimate(records: unknown, generatedAt: Date, id: string): LoanEstimateRecord[] {
  return [...loanEstimateRecords(records),
    { id, generatedAt: generatedAt.toISOString(), deliveredAt: null, deliveryMethod: null }];
}

/** Delivery applies to the newest generation only, and only once. */
export function deliverNewestLoanEstimate(records: unknown, deliveredAt: Date): LoanEstimateRecord[] {
  const current = loanEstimateRecords(records);
  const newest = newestLoanEstimate(current);
  if (!newest || newest.deliveredAt) return current;
  return current.map(record => record.id === newest.id
    ? { ...record, deliveredAt: deliveredAt.toISOString(), deliveryMethod: LOAN_ESTIMATE_DELIVERY_METHOD }
    : record);
}
