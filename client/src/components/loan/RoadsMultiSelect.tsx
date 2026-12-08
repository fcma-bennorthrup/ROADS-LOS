import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import type { DropdownOption } from "./RoadsDropdown";

interface RoadsMultiSelectProps {
  /** Field label; also used for the closed "Label / N" summary when several are selected. */
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  options: DropdownOption[];
  placeholder?: string;
  disabled?: boolean;
  testId?: string;
}

/** Closed-field text from the Figma states: placeholder, one name, or "Label / N". */
export function multiSelectSummary(label: string, values: string[], options: DropdownOption[]): string {
  if (values.length === 0) return "";
  if (values.length === 1) return options.find(option => option.value === values[0])?.label ?? "";
  return `${label} / ${values.length}`;
}

/** Field-style dropdown whose menu is the design system's multi-select filter menu. */
export function RoadsMultiSelect({
  label, values, onChange, options, placeholder = "Select", disabled = false, testId,
}: RoadsMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);

  useEffect(() => {
    if (!open) return;
    const handleMouseDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const summary = multiSelectSummary(label, values, options);
  const toggle = (value: string) => onChange(values.includes(value)
    ? values.filter(item => item !== value)
    // Keep the menu's order so the first-listed owner stays first.
    : options.map(option => option.value).filter(item => item === value || values.includes(item)));

  return (
    <div style={{ position: "relative" }} ref={containerRef}>
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        aria-expanded={!disabled && open}
        aria-haspopup="true"
        aria-label={label}
        onClick={() => setOpen(value => !value)}
        className={summary ? "label-strong" : "body-100"}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "var(--roads-spacing-component-xs)",
          padding: "var(--roads-spacing-component-xs) var(--roads-spacing-component-m)",
          backgroundColor: disabled ? "var(--roads-bg-light)" : "var(--roads-bg-primary)",
          border: disabled ? "1px solid var(--roads-border-subtle)" : "1px solid var(--roads-border-dark)",
          borderRadius: "var(--roads-radius-2xs)",
          color: disabled || !summary ? "var(--roads-text-tertiary)" : "var(--roads-text-primary)",
          cursor: disabled ? "default" : "pointer",
          lineHeight: "20px",
          height: 40,
        }}
        data-testid={testId}
      >
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{summary || placeholder}</span>
        <ChevronDown style={{ width: 16, height: 16, flexShrink: 0, color: disabled ? "var(--roads-text-tertiary)" : "var(--roads-icon-dark)" }} />
      </button>

      {open && !disabled && options.length > 0 && (
        <div
          role="group"
          aria-label={`${label} options`}
          style={{
            position: "absolute",
            top: "calc(100% + 4px)",
            left: 0,
            width: "100%",
            zIndex: 50,
            backgroundColor: "var(--roads-bg-primary)",
            borderRadius: "var(--roads-radius-2xs)",
            // Elevation 300, matching the single-select dropdown menu.
            boxShadow: "0px 8px 16px rgba(39,51,51,0.24)",
            padding: "var(--roads-spacing-component-xs)",
            display: "flex",
            flexDirection: "column",
            gap: "var(--roads-spacing-component-xs)",
            maxHeight: 400,
            overflowY: "auto",
          }}
          data-testid={testId ? `${testId}-menu` : undefined}
        >
          {options.map(option => {
            const checked = values.includes(option.value);
            return (
              <label
                key={option.value}
                className={checked ? "label-strong" : "body-100"}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--roads-spacing-component-xs)",
                  height: 40,
                  padding: "var(--roads-spacing-component-s) var(--roads-spacing-component-m)",
                  borderRadius: "var(--roads-radius-2xs)",
                  color: checked ? "var(--roads-text-brand)" : "var(--roads-text-primary)",
                  lineHeight: "20px",
                  whiteSpace: "nowrap",
                  cursor: "pointer",
                }}
                onMouseEnter={event => { event.currentTarget.style.backgroundColor = "var(--roads-bg-light)"; }}
                onMouseLeave={event => { event.currentTarget.style.backgroundColor = "transparent"; }}
                data-testid={testId ? `${testId}-option-${option.value.toLowerCase().replace(/[\s/]+/g, "-")}` : undefined}
              >
                <span style={{ position: "relative", width: 20, height: 20, flexShrink: 0 }}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(option.value)}
                    style={{
                      appearance: "none",
                      margin: 0,
                      width: 20,
                      height: 20,
                      display: "block",
                      borderRadius: "var(--roads-radius-2xs)",
                      border: checked ? "none" : "1px solid var(--roads-border-dark)",
                      backgroundColor: checked ? "var(--roads-bg-brand)" : "var(--roads-bg-primary)",
                      cursor: "pointer",
                    }}
                  />
                  {checked && (
                    <Check aria-hidden style={{
                      position: "absolute", top: 2, left: 2, width: 16, height: 16,
                      color: "var(--roads-text-reverse)", pointerEvents: "none",
                    }} />
                  )}
                </span>
                <span>{option.label}</span>
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}
