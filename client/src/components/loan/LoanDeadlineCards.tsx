import { useLocation } from "wouter";
import { useEffect, useState } from "react";
import { addDays, differenceInCalendarDays, format, isValid, parseISO, startOfTomorrow } from "date-fns";
import { Clock3 } from "lucide-react";
import type { LoanApplication } from "@shared/loan-application";
import { EMPTY_CIRCUMSTANCES, FEE_CIRCUMSTANCES_KEY, feeCircumstancesSchema, type CircumstanceReason } from "@shared/fee-circumstances";
import { applicationStore } from "@/lib/loan-application-store";
import { toast } from "@/hooks/use-toast";
import { ChangeCircumstanceDialog } from "./ChangeCircumstanceDialog";

function useToday() {
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function refresh() {
      clearTimeout(timer);
      setToday(new Date());
      timer = setTimeout(refresh, startOfTomorrow().getTime() - Date.now());
    }
    refresh();
    window.addEventListener("focus", refresh);
    return () => { clearTimeout(timer); window.removeEventListener("focus", refresh); };
  }, []);
  return today;
}

function SmallButton({ primary, children, onClick }: {
  primary?: boolean; children: string; onClick?: () => void;
}) {
  return <button type="button" className="body-200-strong" disabled={!onClick} onClick={onClick}
    style={{
      minHeight: 24, padding: "0 var(--roads-spacing-component-xs)",
      borderRadius: "var(--roads-radius-2xs)",
      backgroundColor: primary ? "var(--roads-bg-action)" : "var(--roads-bg-primary)",
      border: primary ? "none" : "1px solid var(--roads-border-dark)",
      color: primary ? "var(--roads-text-reverse)" : onClick ? "var(--roads-text-primary)" : "var(--roads-text-tertiary)",
      cursor: onClick ? "pointer" : "default",
    }}>{children}</button>;
}

function DeadlineCard({ kind, title, detail, onGenerate, action, onClick }: {
  kind: "trid" | "ecoa"; title: string; detail: string; onGenerate: () => void; action: string; onClick?: () => void;
}) {
  const tone = kind === "trid" ? "error" : "warning";
  const accent = `var(--roads-text-${tone})`;
  return <section aria-label={kind.toUpperCase()} className="flex flex-wrap items-center justify-between" style={{
    minWidth: 0, overflowWrap: "anywhere", gap: "var(--roads-spacing-component-xs)",
    padding: "var(--roads-spacing-component-2xs) var(--roads-spacing-component-l)",
    backgroundColor: `var(--roads-bg-${tone}-subtle)`,
    borderRadius: "var(--roads-radius-round)", color: "var(--roads-text-primary)",
  }}>
    <div className="flex items-center" style={{ gap: "var(--roads-spacing-component-xs)" }}>
      <Clock3 aria-hidden size={16} color={accent} className="shrink-0" />
      <div className="flex flex-wrap items-center" style={{ columnGap: "var(--roads-spacing-component-m)" }}>
        <h2 className="label-strong" data-testid={`chip-${kind}-days`}>{title}</h2>
        <p className="body-200">{detail}</p>
      </div>
    </div>
    <div className="flex flex-wrap items-center justify-center" style={{ gap: "var(--roads-spacing-component-xs)" }}>
      <SmallButton primary onClick={onGenerate}>{kind === "ecoa" ? "Generate Decision" : "Generate Disclosure"}</SmallButton>
      <SmallButton onClick={onClick}>{action}</SmallButton>
    </div>
  </section>;
}

export function LoanDeadlineCards({ app, showTrid, showEcoa }: {
  app: LoanApplication | null; showTrid: boolean; showEcoa: boolean;
}) {
  const [, navigate] = useLocation();
  function openWorkflow(page: "decisioning" | "documents") {
    if (app) navigate(`~/loans/${app.loan.id}/${page}`, { state: { deadlinePage: page } });
  }
  const today = useToday();
  const [open, setOpen] = useState(false);
  const ecoa = parseISO(app?.businessRules?.ecoa?.triggeredAt ?? "");
  const trid = parseISO(app?.businessRules?.trid?.triggeredAt ?? "");
  const due = addDays(ecoa, 30);
  const remaining = isValid(due) ? Math.max(0, Math.min(30, differenceInCalendarDays(due, today))) : 30;
  const day = isValid(trid) ? Math.max(0, differenceInCalendarDays(today, trid)) : 0;

  async function save(reason: CircumstanceReason, context: string) {
    const current = applicationStore.document;
    if (!current || current.loan.id !== app?.loan.id || current.generation !== app.generation) {
      throw new Error("The active loan changed. Reopen the loan and try again.");
    }
    const history = feeCircumstancesSchema.parse(current.sections[FEE_CIRCUMSTANCES_KEY] ?? EMPTY_CIRCUMSTANCES);
    applicationStore.write(FEE_CIRCUMSTANCES_KEY, {
      ...history, records: [...history.records, {
        id: crypto.randomUUID(), savedAt: new Date().toISOString(), reason, context, changes: [],
      }],
    });
    await applicationStore.flush();
    toast({ variant: "success", title: "Change of circumstance saved." });
  }

  return <>
    {(showEcoa || showTrid) && <div className="flex flex-col ml-auto" style={{ gap: "var(--roads-spacing-component-xs)", width: "max-content", maxWidth: "100%" }}>
      {showEcoa && <DeadlineCard kind="ecoa" title={`${remaining} ECOA ${remaining === 1 ? "day" : "days"} remaining`}
        detail={`Decision needed by ${isValid(due) ? format(due, "MMM d, yyyy") : "—"}`} onGenerate={() => openWorkflow("decisioning")} action="Generate NOIA" />}
      {showTrid && <DeadlineCard kind="trid" title={`TRID day ${day}`}
        detail={app?.sections["trid-card-document"] === "cd" ? "Redisclose Closing Disclosure" : "Redisclose Loan Estimate"}
        onGenerate={() => openWorkflow("documents")} action="CoC Reason" onClick={() => setOpen(true)} />}
    </div>}
    {open && <ChangeCircumstanceDialog onClose={() => setOpen(false)} onSave={save} />}
  </>;
}
