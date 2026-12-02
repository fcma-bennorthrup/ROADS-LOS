import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import { RoadsDropdown } from "./RoadsDropdown";
import { ClosingDocumentIcon } from "./ClosingDocumentIcon";
import { ITEMS_PER_PAGE_OPTIONS } from "./history-data";
import {
  formatDocumentTimestamp, sortLoanEstimates, type LoanEstimateRecord,
} from "@/lib/loan-estimate-history";
import "./ClosingDocumentsContent.css";

interface LoanEstimateTableProps {
  records: LoanEstimateRecord[];
  generating: boolean;
}

/** Same card/table treatment as the Closing Disclosure history, with Change Log pagination. */
export function LoanEstimateTable({ records, generating }: LoanEstimateTableProps) {
  const [sortDirection, setSortDirection] = useState<"desc" | "asc">("desc");
  const [itemsPerPage, setItemsPerPage] = useState(ITEMS_PER_PAGE_OPTIONS[0].value);
  const [currentPage, setCurrentPage] = useState(1);

  const sorted = useMemo(() => sortLoanEstimates(records, sortDirection), [records, sortDirection]);
  const perPage = parseInt(itemsPerPage, 10);
  const totalPages = Math.max(1, Math.ceil(sorted.length / perPage));
  const page = Math.min(currentPage, totalPages);
  const visible = sorted.slice((page - 1) * perPage, page * perPage);
  const SortIcon = sortDirection === "desc" ? ArrowDown : ArrowUp;

  const pageButton = (delta: number, disabled: boolean, label: string, testId: string) => (
    <button
      type="button"
      onClick={() => setCurrentPage(Math.max(1, Math.min(totalPages, page + delta)))}
      disabled={disabled}
      aria-label={label}
      style={{
        background: "none", border: "none", padding: 0, display: "flex", alignItems: "center",
        cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.3 : 1,
      }}
      data-testid={testId}
    >
      {delta < 0
        ? <ChevronLeft style={{ width: 20, height: 20, color: "var(--roads-icon-dark)" }} />
        : <ChevronRight style={{ width: 20, height: 20, color: "var(--roads-icon-dark)" }} />}
    </button>
  );

  return (
    <section className="closing-disclosure-history" aria-labelledby="loan-estimate-history-title"
      data-testid="loan-estimate-history">
      <h2 id="loan-estimate-history-title" className="headline-200 closing-disclosure-history-title">
        Loan Estimate
      </h2>
      <div className="closing-disclosure-table-scroll" tabIndex={0}
        role="region" aria-label="Loan Estimate history, scroll horizontally for all columns">
        <table className="closing-disclosure-table">
          <thead>
            <tr>
              <th scope="col" aria-sort={sortDirection === "desc" ? "descending" : "ascending"}>
                <button
                  type="button"
                  onClick={() => { setSortDirection(d => (d === "desc" ? "asc" : "desc")); setCurrentPage(1); }}
                  style={{
                    display: "inline-flex", alignItems: "center", gap: "var(--roads-spacing-component-xs)",
                    background: "none", border: "none", padding: 0, font: "inherit", color: "inherit", cursor: "pointer",
                  }}
                  data-testid="button-sort-loan-estimate-generated"
                >
                  Date Generated
                  <SortIcon aria-hidden="true" style={{ width: 16, height: 16, color: "var(--roads-icon-dark)" }} />
                </button>
              </th>
              <th scope="col">Delivery Date</th>
              <th scope="col">Delivery Method</th>
              <th scope="col" aria-label="Document preview" />
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 ? (
              <tr>
                <td className="closing-disclosure-empty" colSpan={4} data-testid="text-loan-estimate-empty">
                  {generating
                    ? "Your new Loan Estimate will appear here when generation is complete."
                    : "No Loan Estimates have been generated"}
                </td>
              </tr>
            ) : visible.map(record => (
              <tr key={record.id} data-testid={`row-loan-estimate-${record.id}`}>
                <td data-testid={`text-loan-estimate-generated-${record.id}`}>
                  {formatDocumentTimestamp(record.generatedAt)}
                </td>
                <td data-testid={`text-loan-estimate-delivery-date-${record.id}`}>
                  {record.deliveredAt ? formatDocumentTimestamp(record.deliveredAt) : ""}
                </td>
                <td data-testid={`text-loan-estimate-delivery-method-${record.id}`}>
                  {record.deliveredAt ? record.deliveryMethod ?? "" : ""}
                </td>
                <td className="closing-disclosure-icon-cell">
                  <button
                    type="button"
                    className="closing-disclosure-icon-button"
                    aria-label="View Loan Estimate"
                    onClick={() => { /* No Loan Estimate document exists in the prototype. */ }}
                    data-testid={`button-view-loan-estimate-${record.id}`}
                  >
                    <ClosingDocumentIcon kind="file" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div
        className="flex items-center justify-end flex-wrap"
        style={{
          backgroundColor: "var(--roads-bg-light)",
          padding: "var(--roads-spacing-component-l)",
          borderTop: "1px solid var(--roads-border-subtle)",
          gap: "var(--roads-spacing-layout-xs)",
        }}
        data-testid="loan-estimate-footer"
      >
        <div className="flex items-center" style={{ gap: "var(--roads-spacing-component-xs)" }}>
          <span className="body-100" style={{ color: "var(--roads-text-primary)", lineHeight: "24px", whiteSpace: "nowrap" }}>
            Items per page:
          </span>
          <RoadsDropdown
            value={itemsPerPage}
            onChange={value => { setItemsPerPage(value); setCurrentPage(1); }}
            options={ITEMS_PER_PAGE_OPTIONS}
            variant="inline"
            ariaLabel="Items per page"
            testId="select-loan-estimate-items-per-page"
            openUpward
          />
        </div>
        <div className="flex items-center" style={{ gap: "var(--roads-spacing-layout-xs)" }}>
          <span className="body-100" style={{ color: "var(--roads-text-primary)", lineHeight: "24px", whiteSpace: "nowrap" }}
            data-testid="text-loan-estimate-page">
            Page {page} of {totalPages}
          </span>
          {pageButton(-1, page <= 1, "Previous page", "button-loan-estimate-prev-page")}
          {pageButton(1, page >= totalPages, "Next page", "button-loan-estimate-next-page")}
        </div>
      </div>
    </section>
  );
}
