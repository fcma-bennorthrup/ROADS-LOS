import { deadlineColors, ecoaLevel, tridLevel } from "@/lib/deadline-colors";
import { useEffect, useState } from "react";
import { Clock3 } from "lucide-react";
import { addDays, differenceInCalendarDays, format, isValid, parseISO, startOfTomorrow } from "date-fns";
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

function DeadlineCard({ kind, level, title, detail, action, onClick }: {
  level: keyof typeof deadlineColors; kind: "trid" | "ecoa"; title: string; detail: string; action: string; onClick?: () => void;
}) {
  const colors = deadlineColors[level];
  return <section aria-label={kind.toUpperCase()} className="flex flex-wrap items-center justify-between" style={{
    minWidth: 0, overflowWrap: "anywhere", gap: "var(--roads-spacing-component-xs)",
    padding: "var(--roads-spacing-component-2xs) var(--roads-spacing-component-l)",
    backgroundColor: colors.background,
    borderRadius: "var(--roads-radius-2xs)", color: "var(--roads-text-primary)",
  }}>
    <div className="flex items-center" style={{ gap: "var(--roads-spacing-component-xs)" }}>
      <Clock3 aria-hidden size={16} color={colors.icon} className="shrink-0" />
      <div className="flex flex-wrap items-center" style={{ columnGap: "var(--roads-spacing-component-m)" }}>
        <h2 className="label-strong" data-testid={`chip-${kind}-days`}>{title}</h2>
        <p className="body-200">{detail}</p>
      </div>
    </div>
    <button type="button" className="body-200-strong" disabled={!onClick} onClick={onClick}
      style={{ minHeight: 24, color: onClick ? "var(--roads-text-brand)" : "var(--roads-text-disabled)", cursor: onClick ? "pointer" : "default" }}>
      {action}
    </button>
  </section>;
}

export function LoanDeadlineCards({ app, showTrid, showEcoa }: {
  app: LoanApplication | null; showTrid: boolean; showEcoa: boolean;
}) {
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
      {showEcoa && <DeadlineCard kind="ecoa" level={ecoaLevel(remaining)} title={`${remaining} ECOA ${remaining === 1 ? "day" : "days"} remaining`}
        detail={`Decision needed by ${isValid(due) ? format(due, "MMM d, yyyy") : "—"}`} action="Generate NOIA" />}
      {showTrid && <DeadlineCard kind="trid" level={tridLevel(day)} title={`TRID day ${day}`}
        detail={app?.sections["trid-card-document"] === "cd" ? "Redisclose Closing Disclosure" : "Redisclose Loan Estimate"}
        action="Change of Circumstance Reason" onClick={() => setOpen(true)} />}
    </div>}
    {open && <ChangeCircumstanceDialog onClose={() => setOpen(false)} onSave={save} />}
  </>;
}
