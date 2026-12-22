import "./LoanContentLayout.css";
import { useEffect, useRef, useState } from "react";
import * as Tooltip from "@radix-ui/react-tooltip";
import { needsEstimateReason } from "@shared/business-rules/trid";
import { FEE_CIRCUMSTANCES_KEY, type FeeCircumstances } from "@shared/fee-circumstances";
import { useApplicationStatus, useLoanState } from "@/contexts/loan-application-context";
import { useChecklist } from "@/contexts/checklist-context";
import { useActivityPanel } from "@/contexts/loan-activity-context";
import { formatActivityTimestamp } from "@/lib/loan-activity";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  LOAN_ESTIMATE_HISTORY_KEY, appendLoanEstimate, deliverNewestLoanEstimate, formatDocumentTimestamp,
  loanEstimateRecords, newestLoanEstimate,
} from "@/lib/loan-estimate-history";
import { LoanEstimateTable } from "./LoanEstimateTable";
import "./ClosingDocumentsContent.css";

type GenerationState = "idle" | "generating" | "generated";

function getActivityId(baseId: string, existingIds: Array<number | string>): string {
  if (!existingIds.includes(baseId)) return baseId;
  const refirePrefix = `${baseId}-refire-`;
  const refireCount = existingIds.filter(
    (id) => typeof id === "string" && id.startsWith(refirePrefix),
  ).length;
  return `${refirePrefix}${refireCount + 1}`;
}

function AnimatedEllipsis() {
  const [dots, setDots] = useState(1);

  useEffect(() => {
    const interval = setInterval(() => {
      setDots((prev) => (prev >= 3 ? 1 : prev + 1));
    }, 400);
    return () => clearInterval(interval);
  }, []);

  return <span>{".".repeat(dots)}</span>;
}

const formatTimestamp = formatDocumentTimestamp;

interface SecondaryAction {
  label: string;
  onClick: () => void;
  testId?: string;
  marksDelivered?: boolean;
  disabled?: boolean;
}

interface DocumentPresentationProps {
  title: string;
  idleText: string;
  generatingText: string;
  generateLabel: string;
  secondaryActions?: SecondaryAction[];
  testIdPrefix: string;
}

interface DocumentProgress {
  generationState: GenerationState;
  lastGenerated: string | null;
  lastDelivered: string | null;
  error: string | null;
  generate: () => void;
  deliver: () => void;
}

interface DocumentSectionProps extends DocumentPresentationProps {
  onGenerated?: (generatedAt: Date) => void;
  resetVersion?: number;
  retainedProgress?: DocumentProgress;
}

/** Local progress deliberately cancels on unmount and captures the start-time callback. */
function useLocalDocumentProgress(
  onGenerated: DocumentSectionProps["onGenerated"],
  resetVersion: DocumentSectionProps["resetVersion"],
  section: string,
): DocumentProgress {
  const [generationState, setGenerationState] = useLoanState<GenerationState>(`${section}-generation`, "idle", "idle", false);
  const [lastGenerated, setLastGenerated] = useLoanState<string | null>(`${section}-generated-at`, null, null, false);
  const [lastDelivered, setLastDelivered] = useLoanState<string | null>(`${section}-delivered-at`, null, null, false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousReset = useRef(resetVersion);

  useEffect(() => {
    if (previousReset.current === resetVersion) return;
    previousReset.current = resetVersion;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setGenerationState("idle");
    setLastGenerated(null);
    setLastDelivered(null);
  }, [resetVersion]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleGenerate = () => {
    setGenerationState("generating");
    timerRef.current = setTimeout(() => {
      const generatedAt = new Date();
      setLastGenerated(formatTimestamp());
      setGenerationState("generated");
      onGenerated?.(generatedAt);
    }, 5000);
  };

  return {
    generationState,
    lastGenerated,
    lastDelivered,
    error: null,
    generate: handleGenerate,
    deliver: () => setLastDelivered(formatTimestamp()),
  };
}

/** Retained timestamps are ISO values; local timestamps are already display strings. */
function retainedDocumentPresentation(progress: DocumentProgress): DocumentProgress {
  return {
    ...progress,
    lastGenerated: progress.lastGenerated && formatTimestamp(progress.lastGenerated),
    lastDelivered: progress.lastDelivered && formatTimestamp(progress.lastDelivered),
    generate: () => progress.generate(),
    deliver: () => progress.deliver(),
  };
}

export function DocumentSection({
  onGenerated,
  resetVersion,
  retainedProgress,
  ...presentation
}: DocumentSectionProps) {
  // Keep the local controller mounted even in retained mode, preserving mode switches.
  const localProgress = useLocalDocumentProgress(onGenerated, resetVersion, presentation.testIdPrefix);
  const progress = retainedProgress ? retainedDocumentPresentation(retainedProgress) : localProgress;
  return <DocumentSectionPresentation {...presentation} progress={progress} />;
}

function DocumentSectionPresentation({
  title,
  idleText,
  generatingText,
  generateLabel,
  secondaryActions,
  testIdPrefix,
  progress,
}: DocumentPresentationProps & { progress: DocumentProgress }) {
  const { generationState, lastGenerated, lastDelivered, error } = progress;
  const generationDisabled = generationState === "generating" || Boolean(error);

  return (
    <div className="loan-document-group flex flex-col" style={{ gap: "var(--roads-spacing-component-l)" }}>
      <h2
        className="loan-document-heading headline-200"
        style={{ color: "var(--roads-text-primary)" }}
        data-testid={`text-${testIdPrefix}-title`}
      >
        {title}
      </h2>

      <div className="loan-document-content flex flex-col" style={{ gap: "var(--roads-spacing-component-l)" }}>
        <p
          className="body-100"
          style={{ color: "var(--roads-text-secondary)" }}
          data-testid={`text-${testIdPrefix}-status`}
        >
          {generationState === "idle" && idleText}
          {generationState === "generating" && (
            <span>
              {generatingText}<AnimatedEllipsis />
            </span>
          )}
          {generationState === "generated" && `Last Generated: ${lastGenerated}`}
        </p>

        {lastDelivered && (
          <p
            className="body-100"
            style={{ color: "var(--roads-text-secondary)" }}
            data-testid={`text-${testIdPrefix}-delivered`}
          >
            {`Marked Delivered: ${lastDelivered}`}
          </p>
        )}

        {error && (
          <p className="body-100" role="alert" style={{ color: "var(--roads-text-error)" }}
            data-testid={`alert-${testIdPrefix}-error`}>
            {error}
          </p>
        )}

        <div className="flex items-center" style={{ gap: "var(--roads-spacing-component-l)" }}>
          <button
            onClick={() => {
              if (generationDisabled) return;
              progress.generate();
            }}
            aria-disabled={generationDisabled}
            className="roads-primary-action label-strong"
            style={{
              backgroundColor: "var(--roads-bg-action)",
              color: "var(--roads-text-reverse)",
              padding:
                "var(--roads-spacing-component-xs) var(--roads-spacing-component-l)",
              borderRadius: "var(--roads-radius-2xs)",
              border: "none",
              cursor: generationDisabled ? "not-allowed" : "pointer",
              whiteSpace: "nowrap",
            }}
            data-testid={`button-generate-${testIdPrefix}`}
          >
            {generateLabel}
          </button>

          {(secondaryActions ?? []).map((action, index) => (
            <button
              key={`${testIdPrefix}-secondary-${index}`}
              onClick={() => {
                if (action.disabled || generationState !== "generated" || (action.marksDelivered && error)) return;
                action.onClick();
                if (action.marksDelivered) {
                  progress.deliver();
                }
              }}
              aria-disabled={action.disabled || generationState !== "generated" || Boolean(action.marksDelivered && error)}
              className="label-strong"
              style={{
                backgroundColor: "var(--roads-bg-primary)",
                color: "var(--roads-text-primary)",
                padding:
                  "var(--roads-spacing-component-xs) var(--roads-spacing-component-l)",
                borderRadius: "var(--roads-radius-2xs)",
                border: "1px solid var(--roads-border-dark)",
                cursor: action.disabled || generationState !== "generated" ? "not-allowed" : "pointer",
                whiteSpace: "nowrap",
              }}
              data-testid={
                action.testId ??
                (index === 0
                  ? `button-secondary-${testIdPrefix}`
                  : `button-secondary-${testIdPrefix}-${index}`)
              }
            >
              {action.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function DocumentsContent() {
  const { completeAction, getActionStatus, demoResetVersion } = useChecklist();
  const { addActivity, activityItems } = useActivityPanel();

  const handleEarlyDisclosuresGenerated = (generatedAt: Date) => {
    if (getActionStatus("Early Disclosures", 0) === "complete") return;

    completeAction("Early Disclosures", 0);
    addActivity({
      id: "early-disclosures-generated",
      title: "Document Generated",
      description: "Early Disclosures generated",
      timestamp: formatActivityTimestamp(generatedAt),
      date: generatedAt,
    });
  };

  const handleEarlyDisclosuresDelivered = () => {
    if (getActionStatus("Early Disclosures", 1) === "complete") return;

    const deliveredAt = new Date();
    completeAction("Early Disclosures", 1);
    addActivity({
      id: "early-disclosures-delivered",
      title: "Document Delivered",
      description: "Early Disclosures delivered",
      timestamp: formatActivityTimestamp(deliveredAt),
      date: deliveredAt,
    });
  };

  const handleLoanEstimateGenerated = (generatedAt: Date) => {
    const actionStatus = getActionStatus("Loan Estimate", 0);
    if (actionStatus === "complete") return;
    const isRepeat = activityItems.some((item) => item.id === "loan-estimate-generated");

    completeAction("Loan Estimate", 0);
    addActivity({
      id: isRepeat
        ? getActivityId(
            "loan-estimate-generated",
            activityItems.map((item) => item.id),
          )
        : "loan-estimate-generated",
      title: "Document Generated",
      description: "Loan Estimate generated",
      timestamp: formatActivityTimestamp(generatedAt),
      date: generatedAt,
    });
  };

  const handleLoanEstimateDelivered = () => {
    if (getActionStatus("Loan Estimate", 1) === "complete") return;

    const deliveredAt = new Date();
    const isRepeat = activityItems.some((item) => item.id === "loan-estimate-delivered");
    completeAction("Loan Estimate", 1);
    addActivity({
      id: isRepeat
        ? getActivityId(
            "loan-estimate-delivered",
            activityItems.map((item) => item.id),
          )
        : "loan-estimate-delivered",
      title: "Document Delivered",
      description: "Loan Estimate delivered",
      timestamp: formatActivityTimestamp(deliveredAt),
      date: deliveredAt,
    });
  };

  const [activeTab, setActiveTab] = useState("at-app-disclosures");
  const [savedEstimates, setSavedEstimates] = useLoanState<unknown>(LOAN_ESTIMATE_HISTORY_KEY, [], [], false);
  const estimates = loanEstimateRecords(savedEstimates);
  const previousReset = useRef(demoResetVersion);
  useEffect(() => {
    if (previousReset.current === demoResetVersion) return;
    previousReset.current = demoResetVersion;
    setSavedEstimates([]);
  }, [demoResetVersion]);

  const estimateProgress = useLocalDocumentProgress((generatedAt) => {
    setSavedEstimates((previous: unknown) => appendLoanEstimate(previous, generatedAt, crypto.randomUUID()));
    handleLoanEstimateGenerated(generatedAt);
  }, demoResetVersion, "loan-estimate");
  const estimateGenerating = estimateProgress.generationState === "generating";
  const store = useApplicationStatus();
  const savedReasons = store.savedSections?.[FEE_CIRCUMSTANCES_KEY] as FeeCircumstances | undefined;
  const missingReason = needsEstimateReason(store.document?.businessRules?.trid, savedReasons?.records ?? []);
  const generateEstimateButton = (
    <button type="button" disabled={estimateGenerating || missingReason}
      onClick={() => { if (!estimateGenerating && !missingReason) estimateProgress.generate(); }}
      style={missingReason ? { pointerEvents: "none" } : undefined}
      className="label-strong closing-documents-button closing-documents-button-primary"
      data-testid="button-generate-loan-estimate">
      Generate Loan Estimate
    </button>
  );
  const newestEstimate = newestLoanEstimate(estimates);
  const canDeliverEstimate = !estimateGenerating && Boolean(newestEstimate && !newestEstimate.deliveredAt) &&
    getActionStatus("Loan Estimate", 0) === "complete";

  const deliverEstimate = () => {
    if (!canDeliverEstimate) return;
    handleLoanEstimateDelivered();
    estimateProgress.deliver();
    setSavedEstimates((previous: unknown) => deliverNewestLoanEstimate(previous, new Date()));
  };

  return (
    <div className="closing-documents-content" data-testid="disclosures-content">
      <h1 className="headline-200 closing-documents-heading" data-testid="text-disclosures-title">
        Disclosures
      </h1>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="closing-documents-tabs">
        <TabsList aria-label="Disclosure types" className="closing-documents-tab-list">
          <TabsTrigger className="label-strong closing-documents-tab" value="at-app-disclosures"
            data-testid="tab-at-app-disclosures">
            At-App Disclosures
          </TabsTrigger>
          <TabsTrigger className="label-strong closing-documents-tab" value="loan-estimate"
            data-testid="tab-loan-estimate">
            Loan Estimate
          </TabsTrigger>
        </TabsList>

        <TabsContent value="at-app-disclosures" forceMount hidden={activeTab !== "at-app-disclosures"}
          className="closing-documents-panel">
          <DocumentSection
            title="At-App Disclosures"
            idleText="No At-App Disclosures have been generated"
            generatingText="Generating At-App Disclosures"
            generateLabel="Generate At-App Disclosures"
            secondaryActions={[
              {
                label: "Download At-App Disclosures",
                onClick: () => { /* PDF previews retired; retain the prototype control. */ },
              },
              {
                label: "Deliver At-App Disclosures",
                onClick: handleEarlyDisclosuresDelivered,
                marksDelivered: true,
              },
            ]}
            testIdPrefix="at-app-disclosures"
            onGenerated={handleEarlyDisclosuresGenerated}
            resetVersion={demoResetVersion}
          />
        </TabsContent>

        <TabsContent value="loan-estimate" forceMount hidden={activeTab !== "loan-estimate"}
          className="closing-documents-panel">
          <div className="closing-disclosure-toolbar">
            {missingReason ? (
              <Tooltip.Provider delayDuration={0}>
                <Tooltip.Root>
                  <Tooltip.Trigger asChild>
                    <span tabIndex={0} className="inline-flex cursor-not-allowed" aria-label="Generate Loan Estimate" role="group">
                      {generateEstimateButton}
                    </span>
                  </Tooltip.Trigger>
                  <Tooltip.Portal>
                    <Tooltip.Content className="body-200 z-50" side="top" sideOffset={8} collisionPadding={8}
                      style={{
                        maxWidth: "min(360px, var(--radix-tooltip-content-available-width))",
                        whiteSpace: "normal", overflowWrap: "anywhere", padding: "var(--roads-spacing-component-xs)",
                        background: "var(--roads-text-primary)", color: "var(--roads-text-reverse)",
                        borderRadius: "var(--roads-radius-2xs)", boxShadow: "0 8px 16px rgba(39,51,51,.24)",
                      }}>
                      You can't generate a loan estimate until you provide a change of circumstance reason
                    </Tooltip.Content>
                  </Tooltip.Portal>
                </Tooltip.Root>
              </Tooltip.Provider>
            ) : generateEstimateButton}
            <button
              type="button"
              onClick={deliverEstimate}
              disabled={!canDeliverEstimate}
              className="label-strong closing-documents-button"
              data-testid="button-deliver-loan-estimate"
            >
              Deliver Loan Estimate
            </button>
          </div>

          <div className="closing-disclosure-feedback" aria-live="polite">
            {estimateGenerating && (
              <p className="body-200" data-testid="status-loan-estimate-generating">
                Generating Loan Estimate<AnimatedEllipsis />
              </p>
            )}
          </div>

          <LoanEstimateTable records={estimates} generating={estimateGenerating} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
