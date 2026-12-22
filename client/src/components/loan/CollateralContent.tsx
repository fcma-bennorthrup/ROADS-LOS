import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { emptyEvaluation, type Replacement } from "@shared/collateral-replacement";
import { useEffect, useState } from "react";
import { useLoanDraft, useLoanEditing, useLoanState } from "@/contexts/loan-application-context";
import { applicationStore, loanStorage as localStorage } from "@/lib/loan-application-store";
import { Calendar, Pencil } from "lucide-react";
import { useChecklist, ChecklistStatus } from "@/contexts/checklist-context";
import { useActivityPanel } from "@/contexts/loan-activity-context";
import { formatActivityTimestamp } from "@/lib/loan-activity";
import { loanIdFromPath } from "@/lib/loan-path";
import { useLocation } from "wouter";
import { useOptionalLoanId } from "@/contexts/loan-id-context";
import { useToast } from "@/hooks/use-toast";
import type { Borrower } from "@shared/schema";
import { RoadsMultiSelect } from "./RoadsMultiSelect";
import { RoadsField, RoadsTextInput } from "./RoadsField";

function CollateralField({
  label,
  value,
  hasLeadingIcon,
  hasTrailingIcon,
  width,
  isEditing,
  onChange,
}: {
  label: string;
  value: string;
  hasLeadingIcon?: boolean;
  hasTrailingIcon?: boolean;
  width?: string;
  isEditing: boolean;
  onChange?: (value: string) => void;
}) {
  const slug = label.toLowerCase().replace(/\s+/g, "-");
  return (
    <RoadsField label={label} width={width || "288px"} testId={`field-${slug}`}>
      <RoadsTextInput
        currency={hasLeadingIcon}
        editable={isEditing}
        value={value}
        onChange={onChange}
        testId={`input-${slug}`}
        trailing={hasTrailingIcon ? (
          <Calendar className="shrink-0" style={{ width: 16, height: 16, color: "var(--roads-icon-dark)" }} />
        ) : undefined}
      />
    </RoadsField>
  );
}

function StateZipFields({
  stateVal,
  zipVal,
  isEditing,
  onStateChange,
  onZipChange,
}: {
  stateVal: string;
  zipVal: string;
  isEditing: boolean;
  onStateChange: (v: string) => void;
  onZipChange: (v: string) => void;
}) {
  return (
    <div
      className="flex"
      style={{ width: "288px", gap: "var(--roads-spacing-component-3xl)" }}
      data-testid="field-state-zip"
    >
      <CollateralField label="State" value={stateVal} width="124px" isEditing={isEditing} onChange={onStateChange} />
      <CollateralField label="Zip" value={zipVal} width="124px" isEditing={isEditing} onChange={onZipChange} />
    </div>
  );
}

function EditControls({
  isEditing,
  onEdit,
  onSave,
  onDiscard,
  testIdPrefix,
  onReplace,
  busy,
}: {
  onReplace?: () => void;
  busy?: boolean;
  isEditing: boolean;
  onEdit: () => void;
  onSave: () => void;
  onDiscard: () => void;
  testIdPrefix: string;
}) {
  return (
    <div
      className="flex items-center justify-end"
      style={{ padding: "0 var(--roads-spacing-component-3xl)", gap: "var(--roads-spacing-component-xs)" }}
    >
      {!isEditing && onReplace && <AlertDialog>
        <AlertDialogTrigger className="body-200-strong" disabled={busy} style={{
          backgroundColor: "var(--roads-bg-primary)", border: "1px solid var(--roads-border-dark)",
          borderRadius: "var(--roads-radius-2xs)", padding: "var(--roads-spacing-component-3xs) var(--roads-spacing-component-xs)",
          color: "var(--roads-text-primary)",
        }}>Change collateral</AlertDialogTrigger>
        <AlertDialogContent style={{ backgroundColor: "var(--roads-bg-primary)", color: "var(--roads-text-primary)" }}>
          <AlertDialogHeader>
            <AlertDialogTitle className="headline-200">Confirm change</AlertDialogTitle>
            <AlertDialogDescription className="body-100" style={{ color: "var(--roads-text-primary)" }}>
              Complete this action if you intend to replace the currently identified collateral with new collateral.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={onReplace} style={{ backgroundColor: "var(--roads-bg-action)", color: "var(--roads-text-reverse)" }}>Confirm</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>}
      {!isEditing ? (
        <button
          onClick={onEdit}
          className="body-200-strong flex items-center"
          style={{
            backgroundColor: "var(--roads-bg-primary)",
            border: "1px solid var(--roads-border-dark)",
            borderRadius: "var(--roads-radius-2xs)",
            padding: "var(--roads-spacing-component-3xs) var(--roads-spacing-component-xs)",
            color: "var(--roads-text-primary)",
            gap: "var(--roads-spacing-component-2xs)",
          }}
          data-testid={`${testIdPrefix}-button-edit`}
        >
          <Pencil style={{ width: 12, height: 12 }} />
          Edit
        </button>
      ) : (
        <div className="flex items-center" style={{ gap: "var(--roads-spacing-component-xs)" }}>
          <button
            disabled={busy} onClick={onDiscard}
            className="body-200-strong"
            style={{
              backgroundColor: "var(--roads-bg-error)",
              border: "1px solid var(--roads-bg-error)",
              borderRadius: "var(--roads-radius-2xs)",
              padding: "var(--roads-spacing-component-3xs) var(--roads-spacing-component-xs)",
              color: "var(--roads-text-reverse)",
            }}
            data-testid={`${testIdPrefix}-button-discard`}
          >
            Discard Changes
          </button>
          <button
            disabled={busy} onClick={onSave}
            className="body-200-strong"
            style={{
              backgroundColor: "var(--roads-bg-action)",
              color: "var(--roads-text-reverse)",
              border: "1px solid var(--roads-bg-action)",
              borderRadius: "var(--roads-radius-2xs)",
              padding: "var(--roads-spacing-component-3xs) var(--roads-spacing-component-xs)",
            }}
            data-testid={`${testIdPrefix}-button-save`}
          >
            Save
          </button>
        </div>
      )}
    </div>
  );
}

interface AddressData {
  address1: string;
  address2: string;
  city: string;
  county: string;
  state: string;
  zip: string;
}

interface SubjectPropertyData extends AddressData {
  parcel?: string;
  /** Legacy single owner; kept equal to the first selected owner for older readers. */
  collateralOwnerId: string;
  collateralOwnerIds: string[];
  monthlyPropertyTaxes: string;
  monthlyInsurance: string;
}

interface EvaluationData {
  estimatedValue: string;
  evaluationDate: string;
  appraisalType: string;
  landValue: string;
  otherImprovementsValue: string;
  reportedValueTotal: string;
  appraiser: string;
  appraiserCode?: string;
}

interface FullEvaluationData extends EvaluationData, AddressData {}

function AddressFields({
  fields,
  isEditing,
  onFieldChange,
  parcelField,
}: {
  fields: AddressData;
  isEditing: boolean;
  onFieldChange: (key: keyof AddressData) => (value: string) => void;
  parcelField?: { value: string; onChange: (value: string) => void };
}) {
  return (
    <div
      className="flex flex-wrap items-center"
      style={{
        padding: "0 var(--roads-spacing-component-3xl)",
        gap: "var(--roads-spacing-component-3xl)",
      }}
    >
      <CollateralField label="Address 1" value={fields.address1} isEditing={isEditing} onChange={onFieldChange("address1")} />
      <CollateralField label="Address 2" value={fields.address2} isEditing={isEditing} onChange={onFieldChange("address2")} />
      <CollateralField label="City" value={fields.city} isEditing={isEditing} onChange={onFieldChange("city")} />
      <CollateralField label="County" value={fields.county} isEditing={isEditing} onChange={onFieldChange("county")} />
      <StateZipFields
        stateVal={fields.state}
        zipVal={fields.zip}
        isEditing={isEditing}
        onStateChange={onFieldChange("state")}
        onZipChange={onFieldChange("zip")}
      />
      {parcelField && <CollateralField label="Parcel Number" value={parcelField.value}
        isEditing={isEditing} onChange={parcelField.onChange} />}
    </div>
  );
}

function EvalValueFields({
  fields,
  isEditing,
  onFieldChange,
}: {
  fields: EvaluationData;
  isEditing: boolean;
  onFieldChange: (key: keyof EvaluationData) => (value: string) => void;
}) {
  return (
    <div
      className="flex flex-wrap items-center"
      style={{
        padding: "0 var(--roads-spacing-component-3xl)",
        gap: "var(--roads-spacing-component-3xl)",
      }}
    >
      <CollateralField label="Estimated Value" value={fields.estimatedValue} hasLeadingIcon isEditing={isEditing} onChange={onFieldChange("estimatedValue")} />
      <CollateralField label="Evaluation Date" value={fields.evaluationDate} hasTrailingIcon isEditing={isEditing} onChange={onFieldChange("evaluationDate")} />
      <CollateralField label="Appraisal Type" value={fields.appraisalType} isEditing={isEditing} onChange={onFieldChange("appraisalType")} />
      <CollateralField label="Land Value" value={fields.landValue} hasLeadingIcon isEditing={isEditing} onChange={onFieldChange("landValue")} />
      <CollateralField label="Other Improvements Value" value={fields.otherImprovementsValue} hasLeadingIcon isEditing={isEditing} onChange={onFieldChange("otherImprovementsValue")} />
      <CollateralField label="Reported Value Total" value={fields.reportedValueTotal} hasLeadingIcon isEditing={isEditing} onChange={onFieldChange("reportedValueTotal")} />
      <CollateralField label="Appraiser" value={fields.appraiser} isEditing={isEditing} onChange={onFieldChange("appraiser")} />
      <CollateralField label="Appraiser Code" value={fields.appraiserCode ?? ""} isEditing={isEditing} onChange={onFieldChange("appraiserCode")} />
    </div>
  );
}

function EvaluationTabs({
  activeTab,
  onTabChange,
}: {
  activeTab: number;
  onTabChange: (tab: number) => void;
}) {
  return (
    <div
      className="flex items-end"
      style={{ padding: "0 var(--roads-spacing-component-3xl)" }}
    >
      {[1, 2].map((tab) => {
        const isActive = activeTab === tab;
        return (
          <button
            key={tab}
            onClick={() => onTabChange(tab)}
            className="label-strong whitespace-nowrap"
            style={{
              padding: "0 var(--roads-spacing-component-xl)",
              height: "48px",
              display: "flex",
              alignItems: "center",
              color: isActive ? "var(--roads-text-brand)" : "var(--roads-text-primary)",
              borderBottom: isActive
                ? "2px solid var(--roads-border-brand)"
                : "1px solid var(--roads-border-subtle)",
            }}
            data-testid={`tab-evaluation-${tab}`}
          >
            Evaluation {tab}
          </button>
        );
      })}
    </div>
  );
}

export const DEFAULT_ADDRESS: AddressData = {
  address1: "Address",
  address2: "Address 2",
  city: "Louisville",
  county: "Louisville",
  state: "KY",
  zip: "40234",
};

const DEFAULT_EVALUATION: EvaluationData = {
  estimatedValue: "400,000",
  evaluationDate: "01/22/2022",
  appraisalType: "As is",
  landValue: "100,000",
  otherImprovementsValue: "50,000",
  reportedValueTotal: "450,000",
  appraiser: "Jerry Geraldson",
  appraiserCode: "",
};

const EMPTY_ADDRESS: AddressData = {
  address1: "",
  address2: "",
  city: "",
  county: "",
  state: "",
  zip: "",
};

const SUBJECT_PROPERTY_STORAGE_PREFIX = "loan-subject-property";

function getSubjectPropertyStorageKey(location: string): string {
  const loanId = loanIdFromPath(location, "prototype");
  return `${SUBJECT_PROPERTY_STORAGE_PREFIX}:${loanId}`;
}

function loadSubjectProperty(storageKey: string): SubjectPropertyData {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null") as unknown;
    if (
      typeof saved === "object" &&
      saved !== null &&
      Object.keys(EMPTY_ADDRESS).every(
        (key) => key in saved && typeof (saved as Record<string, unknown>)[key] === "string",
      )
    ) {
      return {
        ...(saved as AddressData),
        parcel: typeof (saved as Partial<SubjectPropertyData>).parcel === "string"
          ? (saved as SubjectPropertyData).parcel : "",
        ...normalizeCollateralOwners(saved as Partial<SubjectPropertyData>),
        monthlyPropertyTaxes: typeof (saved as Partial<SubjectPropertyData>).monthlyPropertyTaxes === "string"
          ? (saved as SubjectPropertyData).monthlyPropertyTaxes : "",
        monthlyInsurance: typeof (saved as Partial<SubjectPropertyData>).monthlyInsurance === "string"
          ? (saved as SubjectPropertyData).monthlyInsurance : "",
      };
    }
  } catch {
    // Fall through to the prototype defaults.
  }
  return { ...DEFAULT_ADDRESS, parcel: "", collateralOwnerId: "", collateralOwnerIds: [], monthlyPropertyTaxes: "", monthlyInsurance: "" };
}

/** Saved loans may hold only the legacy single owner; it becomes the first selection. */
function normalizeCollateralOwners(saved: Partial<SubjectPropertyData> | undefined): Pick<SubjectPropertyData, "collateralOwnerId" | "collateralOwnerIds"> {
  const ids = Array.isArray(saved?.collateralOwnerIds)
    ? saved.collateralOwnerIds.filter((id): id is string => typeof id === "string" && id !== "")
    : typeof saved?.collateralOwnerId === "string" && saved.collateralOwnerId ? [saved.collateralOwnerId] : [];
  return { collateralOwnerId: ids[0] ?? "", collateralOwnerIds: ids };
}

const DEFAULT_FULL_EVAL: FullEvaluationData = { ...DEFAULT_ADDRESS, ...DEFAULT_EVALUATION };
const EMPTY_FULL_EVAL: FullEvaluationData = emptyEvaluation;

// Maps each Collateral task button to a checklist task name + action index.
const TASK_BUTTON_ROWS: {
  label: string;
  buttons: {
    label: string;
    taskName: string;
    actionIndex: number;
    activityId: string;
    activityTitle: string;
    activityDescription: string;
  }[];
}[] = [
  {
    label: "Title",
    buttons: [
      {
        label: "Order Title",
        taskName: "Title Work",
        actionIndex: 0,
        activityId: "title-work-requested",
        activityTitle: "Title Work Requested",
        activityDescription: "Title work requested",
      },
      {
        label: "Submit Title",
        taskName: "Title Work",
        actionIndex: 1,
        activityId: "title-work-submitted",
        activityTitle: "Title Work Submitted",
        activityDescription: "Title work submitted for review",
      },
      {
        label: "Review Title",
        taskName: "Title Work",
        actionIndex: 2,
        activityId: "title-work-cleared",
        activityTitle: "Title Work Cleared",
        activityDescription: "Title work cleared",
      },
    ],
  },
  {
    label: "Evaluation",
    buttons: [
      {
        label: "Order Evaluation",
        taskName: "Appraisal Evaluation",
        actionIndex: 0,
        activityId: "appraisal-evaluation-ordered",
        activityTitle: "Appraisal Evaluation Ordered",
        activityDescription: "Appraisal evaluation ordered",
      },
      {
        label: "Complete Evaluation",
        taskName: "Appraisal Evaluation",
        actionIndex: 1,
        activityId: "appraisal-evaluation-complete",
        activityTitle: "Appraisal Evaluation Complete",
        activityDescription: "Appraisal evaluation complete",
      },
      {
        label: "Deliver Evaluation",
        taskName: "Appraisal Evaluation",
        actionIndex: 2,
        activityId: "appraisal-evaluation-delivered",
        activityTitle: "Appraisal Evaluation Delivered",
        activityDescription: "Appraisal evaluation delivered to borrower",
      },
    ],
  },
];

function taskButtonStyle(status: ChecklistStatus): React.CSSProperties {
  if (status === "complete") {
    return {
      backgroundColor: "var(--roads-bg-success)",
      border: "1px solid var(--roads-bg-success)",
      color: "var(--roads-text-reverse)",
      cursor: "default",
    };
  }
  if (status === "in-progress") {
    return {
      backgroundColor: "var(--roads-bg-primary)",
      border: "1px solid var(--roads-text-information)",
      color: "var(--roads-text-information)",
    };
  }
  return {
    backgroundColor: "var(--roads-bg-primary)",
    border: "1px solid var(--roads-border-dark)",
    color: "var(--roads-text-primary)",
  };
}

function TaskButtonsSection({
  loanNumber,
  borrowerName,
}: {
  loanNumber: string;
  borrowerName: string;
}) {
  const { completeAction, getActionStatus } = useChecklist();
  const { addActivity } = useActivityPanel();
  const { toast } = useToast();

  const handleCompleteAction = (button: (typeof TASK_BUTTON_ROWS)[number]["buttons"][number]) => {
    if (getActionStatus(button.taskName, button.actionIndex) === "complete") return;

    const completedAt = new Date();
    completeAction(button.taskName, button.actionIndex);
    addActivity({
      id: button.activityId,
      title: button.activityTitle,
      description: button.activityDescription,
      timestamp: formatActivityTimestamp(completedAt),
      date: completedAt,
    });
    if (button.taskName === "Title Work" && button.actionIndex === 2) {
      toast({
        variant: "information",
        title: "Title Work",
        description: `Title Work cleared for Loan ${loanNumber} | ${borrowerName}`,
        duration: 6000,
      });
    }
  };

  return (
    <div
      className="flex flex-col"
      style={{ gap: "var(--roads-spacing-component-l)" }}
      data-testid="section-task-buttons"
    >
      <div style={{ padding: "0 var(--roads-spacing-component-2xl)" }}>
        <h2
          className="headline-300"
          style={{ color: "var(--roads-text-primary)" }}
        >
          Task Buttons
        </h2>
      </div>
      <div
        className="flex flex-col"
        style={{
          padding: "0 var(--roads-spacing-component-3xl)",
          gap: "var(--roads-spacing-component-xs)",
        }}
      >
        {TASK_BUTTON_ROWS.map((row) => (
          <div
            key={row.label}
            className="flex items-center flex-wrap"
            style={{ gap: "var(--roads-spacing-component-xs)" }}
            data-testid={`task-button-row-${row.label.toLowerCase()}`}
          >
            <span
              className="body-200-strong"
              style={{ color: "var(--roads-text-primary)", minWidth: "96px" }}
            >
              {row.label}
            </span>
            {row.buttons.map((btn) => {
              const status = getActionStatus(btn.taskName, btn.actionIndex);
              const isComplete = status === "complete";
              return (
                <button
                  key={btn.label}
                  className="body-200-strong"
                  onClick={() => handleCompleteAction(btn)}
                  disabled={isComplete}
                  style={{
                    borderRadius: "var(--roads-radius-2xs)",
                    padding: "var(--roads-spacing-component-3xs) var(--roads-spacing-component-xs)",
                    transition: "background-color 150ms ease, border-color 150ms ease, color 150ms ease",
                    ...taskButtonStyle(status),
                  }}
                  data-testid={`button-${btn.label.toLowerCase().replace(/\s+/g, "-")}`}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

interface CollateralContentProps {
  loanNumber?: string;
  borrowerName?: string;
  borrowers?: Pick<Borrower, "id" | "name">[];
}

export function CollateralContent(props: CollateralContentProps = {}) {
  // Re-read all four saved sections only after a successful replacement.
  const [version, setVersion] = useState(0);
  return <CollateralEditor key={version} {...props} onReplaced={() => setVersion(v => v + 1)} />;
}

function CollateralEditor({
  onReplaced,
  loanNumber = "123456789",
  borrowerName = "Richard Jamerson",
  borrowers = [],
}: CollateralContentProps & { onReplaced: () => void }) {
  const [location] = useLocation();
  const loanId = useOptionalLoanId();
  const subjectPropertyStorageKey = loanId ? `${SUBJECT_PROPERTY_STORAGE_PREFIX}:${loanId}` : getSubjectPropertyStorageKey(location);
  const { consumeDemoReset, getActionStatus, setActionStatus } = useChecklist();
  const [replacement, setReplacement] = useState<Replacement | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useLoanEditing("collateral-replacement", !!replacement);
  function beginReplacement() {
    setReplacement({
      property: { ...EMPTY_ADDRESS, parcel: "", collateralOwnerId: "", collateralOwnerIds: [], monthlyPropertyTaxes: "", monthlyInsurance: "" },
      evaluation: { ...EMPTY_FULL_EVAL },
    });
  }
  function discardReplacement() {
    setReplacement(null);
    setError("");
  }
  async function saveReplacement() {
    if (!replacement || saving) return;
    setSaving(true);
    setError("");
    try {
      await applicationStore.replaceCollateral(replacement);
      onReplaced();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Collateral could not be saved.");
      setSaving(false);
    }
  }
  const [editingAddress, setIsEditingAddress] = useState(false);
  const [originalAddress, setOriginalAddress, saveAddress] = useLoanDraft<SubjectPropertyData>("subject-property",
    loadSubjectProperty(subjectPropertyStorageKey));
  const isEditingAddress = editingAddress || !!replacement;
  const addressFields = replacement?.property ?? originalAddress;
  const setAddressFields: typeof setOriginalAddress = next => {
    if (!replacement) return setOriginalAddress(next);
    setReplacement(draft => draft && ({ ...draft, property: typeof next === "function" ? next(draft.property) : next }));
  };
  // Only owners still on the loan are shown; removed borrowers stay saved until edited.
  const savedOwnerIds = normalizeCollateralOwners(addressFields).collateralOwnerIds;
  const collateralOwnerIds = savedOwnerIds.filter(id => borrowers.some(borrower => borrower.id === id));
  const [savedAddressFields, setSavedAddressFields] = useState<SubjectPropertyData>(() =>
    addressFields,
  );

  const [savedSplit, setIsSplit] = useLoanState("appraisal-split", false, false, false);
  const isSplit = !replacement && savedSplit;
  const [activeEvalTab, setActiveEvalTab] = useState(1);

  const [isEditingValue, setIsEditingValue] = useState(false);
  const [eval1Fields, setEval1Fields, saveEval1] = useLoanDraft<FullEvaluationData>("evaluation-1", { ...DEFAULT_FULL_EVAL }, { ...EMPTY_FULL_EVAL }, false);
  const [savedEval1Fields, setSavedEval1Fields] = useState<FullEvaluationData>({ ...eval1Fields });

  const [eval2Fields, setEval2Fields, saveEval2] = useLoanDraft<FullEvaluationData>("evaluation-2", { ...EMPTY_FULL_EVAL }, { ...EMPTY_FULL_EVAL }, false);
  const [savedEval2Fields, setSavedEval2Fields] = useState<FullEvaluationData>({ ...eval2Fields });

  const updateAddressField = (key: Exclude<keyof SubjectPropertyData, "collateralOwnerIds">) => (value: string) => {
    setAddressFields((prev) => ({ ...prev, [key]: value }));
  };

  useEffect(() => {
    if (!consumeDemoReset("collateral")) return;
    const clearedAddress = { ...EMPTY_ADDRESS, parcel: "", collateralOwnerId: "", collateralOwnerIds: [] as string[], monthlyPropertyTaxes: "", monthlyInsurance: "" };
    saveAddress(clearedAddress);
    setAddressFields(clearedAddress);
    setSavedAddressFields(clearedAddress);
    setIsEditingAddress(false);
    try {
      localStorage.setItem(subjectPropertyStorageKey, JSON.stringify(clearedAddress));
    } catch {
      // The prototype remains usable when browser storage is unavailable.
    }
  }, [consumeDemoReset, subjectPropertyStorageKey]);

  const handleAddressSave = () => {
    saveAddress();
    const savedAddress = { ...addressFields };
    setSavedAddressFields(savedAddress);
    setIsEditingAddress(false);
    try {
      localStorage.setItem(subjectPropertyStorageKey, JSON.stringify(savedAddress));
    } catch {
      // The prototype remains usable when browser storage is unavailable.
    }
    for (const taskName of ["Title Work", "Appraisal Evaluation"]) {
      if (getActionStatus(taskName, 0) === "not-started") {
        setActionStatus(taskName, 0, "in-progress");
      }
    }
  };

  const activeEvalFields = replacement?.evaluation ?? (activeEvalTab === 1 ? eval1Fields : eval2Fields);
  const setActiveEvalFields = activeEvalTab === 1 ? setEval1Fields : setEval2Fields;

  const updateEvalField = (key: keyof FullEvaluationData) => (value: string) => {
    if (replacement) {
      setReplacement(draft => draft && ({ ...draft, evaluation: { ...draft.evaluation, [key]: value } }));
      return;
    }
    setActiveEvalFields((prev) => ({ ...prev, [key]: value }));
  };

  const handleSplitAppraisal = () => {
    setIsSplit(true);
    setActiveEvalTab(1);
  };

  const handleDeleteEvaluation2 = () => {
    setIsSplit(false);
    setActiveEvalTab(1);
    setEval2Fields({ ...EMPTY_FULL_EVAL });
    applicationStore.write("evaluation-2", { ...EMPTY_FULL_EVAL });
    setSavedEval2Fields({ ...EMPTY_FULL_EVAL });
    setIsEditingValue(false);
  };

  const handleValueEdit = () => {
    setSavedEval1Fields({ ...eval1Fields });
    setSavedEval2Fields({ ...eval2Fields });
    setIsEditingValue(true);
  };

  const handleValueSave = () => {
    saveEval1();
    saveEval2();
    setSavedEval1Fields({ ...eval1Fields });
    setSavedEval2Fields({ ...eval2Fields });
    setIsEditingValue(false);
  };

  const handleValueDiscard = () => {
    setEval1Fields({ ...savedEval1Fields });
    setEval2Fields({ ...savedEval2Fields });
    setIsEditingValue(false);
  };

  return (
    <div
      className="flex flex-col flex-1"
      style={{
        padding: "var(--roads-spacing-component-xl) 0",
        paddingBottom: "60px",
        gap: "var(--roads-spacing-component-xl)",
      }}
      {...(saving ? { inert: "" } : {})}
      data-testid="collateral-content"
    >
      <div className="flex flex-col" style={{ gap: "var(--roads-spacing-component-l)" }}>
      <h2
        className="headline-200"
        style={{ color: "var(--roads-text-primary)", padding: "0 var(--roads-spacing-component-xl)" }}
        data-testid="text-collateral-title"
      >
        Collateral
      </h2>
      <div
        className="flex flex-col"
        style={{ gap: "var(--roads-spacing-component-l)" }}
      >
        <h2
          className="headline-300"
          style={{
            color: "var(--roads-text-primary)",
            padding: "0 var(--roads-spacing-component-2xl)",
          }}
          data-testid="section-subject-property"
        >
          Subject Property
        </h2>
        <div className="flex flex-col" style={{ gap: "var(--roads-spacing-component-3xl)" }} data-testid="subject-property-field-grid">
        <AddressFields
          fields={addressFields}
          isEditing={isEditingAddress}
          onFieldChange={updateAddressField}
          parcelField={{ value: addressFields.parcel ?? "", onChange: updateAddressField("parcel") }}
        />
        <div className="flex flex-wrap items-center" style={{
          padding: "0 var(--roads-spacing-component-3xl)",
          gap: "var(--roads-spacing-component-3xl)",
        }}>
          <CollateralField label="Monthly Property Taxes" value={addressFields.monthlyPropertyTaxes ?? ""}
            hasLeadingIcon isEditing={isEditingAddress} onChange={updateAddressField("monthlyPropertyTaxes")} />
          <CollateralField label="Monthly Insurance" value={addressFields.monthlyInsurance ?? ""}
            hasLeadingIcon isEditing={isEditingAddress} onChange={updateAddressField("monthlyInsurance")} />
        </div>
        <div style={{ padding: "0 var(--roads-spacing-component-3xl)" }}>
            <div className="flex flex-col" style={{ width: 288, maxWidth: "100%", gap: "var(--roads-spacing-component-xs)" }}
              data-testid="field-collateral-owner">
              <span className="label-strong" style={{ color: "var(--roads-text-primary)", lineHeight: "16px" }}>
                Collateral Owner
              </span>
              <RoadsMultiSelect
                label="Collateral Owner"
                disabled={!isEditingAddress}
                values={collateralOwnerIds}
                onChange={ids => setAddressFields(prev => ({ ...prev, collateralOwnerId: ids[0] ?? "", collateralOwnerIds: ids }))}
                options={borrowers.map(borrower => ({ value: borrower.id, label: borrower.name }))}
                placeholder={borrowers.length === 0 ? "No borrowers on this loan" :
                  savedOwnerIds.length ? "Previous borrower unavailable" : "Select owner(s)"}
                testId="select-collateral-owner"
              />
            </div>
        </div>
        </div>
        <EditControls
          isEditing={isEditingAddress}
          onEdit={() => { setSavedAddressFields({ ...addressFields }); setIsEditingAddress(true); }}
          onReplace={beginReplacement}
          busy={saving || (!editingAddress && isEditingValue)}
          onSave={replacement ? saveReplacement : handleAddressSave}
          onDiscard={replacement ? discardReplacement : () => { setAddressFields({ ...savedAddressFields }); setIsEditingAddress(false); }}
          testIdPrefix="address"
        />
      </div>
      </div>

      <div
        className="flex flex-col"
        style={{ gap: "var(--roads-spacing-component-l)" }}
      >
        <div
          className="flex flex-col"
          style={{
            padding: "0 var(--roads-spacing-component-2xl)",
            gap: "var(--roads-spacing-component-xs)",
          }}
        >
          <h2
            className="headline-300"
            style={{ color: "var(--roads-text-primary)" }}
            data-testid="section-value"
          >
            Value
          </h2>
          <div
            className="flex items-start"
            style={{
              gap: "var(--roads-spacing-component-l)",
              padding: "0 calc(var(--roads-spacing-component-3xl) - var(--roads-spacing-component-2xl))",
            }}
          >
            <button
              onClick={handleSplitAppraisal}
              disabled={isSplit || !!replacement}
              className="body-200-strong"
              style={{
                backgroundColor: isSplit ? "var(--roads-bg-action-disabled)" : "var(--roads-bg-action)",
                color: "var(--roads-text-reverse)",
                padding: "var(--roads-spacing-component-3xs) var(--roads-spacing-component-xs)",
                borderRadius: "var(--roads-radius-2xs)",
                border: "none",
                cursor: isSplit ? "not-allowed" : "pointer",
              }}
              data-testid="button-split-appraisal"
            >
              Split Appraisal
            </button>
            <button
              onClick={handleDeleteEvaluation2}
              disabled={!isSplit}
              className="body-200-strong"
              style={{
                backgroundColor: !isSplit ? "var(--roads-bg-light)" : "var(--roads-bg-error)",
                color: !isSplit ? "var(--roads-text-secondary)" : "var(--roads-text-reverse)",
                padding: "var(--roads-spacing-component-3xs) var(--roads-spacing-component-xs)",
                borderRadius: "var(--roads-radius-2xs)",
                border: !isSplit ? "1px solid var(--roads-border-subtle)" : "none",
                cursor: !isSplit ? "not-allowed" : "pointer",
                opacity: !isSplit ? 0.6 : 1,
              }}
              data-testid="button-delete-evaluation"
            >
              Delete Evaluation 2
            </button>
          </div>
        </div>

        {isSplit && (
          <EvaluationTabs
            activeTab={activeEvalTab}
            onTabChange={setActiveEvalTab}
          />
        )}

        <div className="flex flex-col" style={{ gap: "var(--roads-spacing-component-3xl)" }} data-testid="evaluation-field-grid">
        {isSplit && (
          <AddressFields
            fields={activeEvalFields}
            isEditing={isEditingValue}
            onFieldChange={updateEvalField as (key: keyof AddressData) => (value: string) => void}
          />
        )}

        <EvalValueFields
          fields={activeEvalFields}
          isEditing={isEditingValue || !!replacement}
          onFieldChange={updateEvalField as (key: keyof EvaluationData) => (value: string) => void}
        />
        </div>

        {error && <p role="alert" style={{ paddingInline: "var(--roads-spacing-component-3xl)", color: "var(--roads-text-error)" }}>{error}</p>}
        <EditControls
          isEditing={isEditingValue || !!replacement}
          busy={saving}
          onEdit={handleValueEdit}
          onSave={replacement ? saveReplacement : handleValueSave}
          onDiscard={replacement ? discardReplacement : handleValueDiscard}
          testIdPrefix="value"
        />
      </div>

      <TaskButtonsSection loanNumber={loanNumber} borrowerName={borrowerName} />
    </div>
  );
}
