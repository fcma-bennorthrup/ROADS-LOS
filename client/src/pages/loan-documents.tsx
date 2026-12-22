import { useHistoryState } from "wouter/use-browser-location";
import { useEffect, useState } from "react";
import { useWorkspaceLoan } from "@/components/loan/LoanWorkspace";
import { SideNav } from "@/components/loan/SideNav";
import { DocumentsContent, ClosingDocumentsContent, DOCUMENTS_NAV_ITEMS } from "@/components/loan/DocumentsContent";
import { CustomerDocumentsContent } from "@/components/loan/CustomerDocumentsContent";

export default function LoanDocumentsPage() {
  const loan = useWorkspaceLoan();
  const [activeNavItem, setActiveNavItem] = useState("Disclosures");
  // A header shortcut can target this tab while another section is already open.
  const navigation = useHistoryState();
  useEffect(() => {
    if (navigation?.deadlinePage === "documents") setActiveNavItem("Disclosures");
  }, [navigation]);
  return <>
    <SideNav activeItem={activeNavItem} onItemChange={setActiveNavItem} items={DOCUMENTS_NAV_ITEMS} />
    <div className="flex flex-1 flex-col overflow-y-auto" style={{ minWidth: 0, paddingBottom: "36px" }}>
      {activeNavItem === "Disclosures" && <DocumentsContent />}
      {activeNavItem === "Closing Documents" && <ClosingDocumentsContent loanId={loan.id} borrowers={loan.borrowers} />}
      {activeNavItem === "Customer Documents" && <CustomerDocumentsContent />}
    </div>
  </>;
}
