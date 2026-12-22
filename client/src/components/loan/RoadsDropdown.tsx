import { useState, useRef, useEffect } from "react";
import { ChevronDown, Check, Search } from "lucide-react";
import { RoadsFieldBox, roadsFieldInputStyle, roadsFieldBoxStyle, roadsFieldTextStyle } from "./RoadsField";

export interface DropdownOption {
  value: string;
  label: string;
}

interface RoadsDropdownProps {
  value: string;
  onChange: (value: string) => void;
  options: DropdownOption[];
  placeholder?: string;
  testId?: string;
  variant?: "standalone" | "inline" | "field";
  openUpward?: boolean;
  ariaLabel?: string;
  disabled?: boolean;
  searchable?: boolean;
}

export function RoadsDropdown({
  value,
  onChange,
  options,
  placeholder = "Select",
  testId,
  variant = "standalone",
  openUpward = false,
  ariaLabel,
  disabled = false,
  searchable = false,
}: RoadsDropdownProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const firstOption = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const filtered = searchable ? options.filter(option =>
    option.label.toLowerCase().includes(query.trim().toLowerCase())) : options;
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  useEffect(() => {
    if (!open) { setQuery(""); return; }
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  const selectedLabel = options.find((o) => o.value === value)?.label || "";

  return (
    <div style={{ position: "relative", flex: variant === "inline" ? 1 : undefined }} ref={containerRef}
      onKeyDown={event => {
        if (searchable && open && event.key === "Escape") {
          event.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
        }
      }}
      onBlur={event => {
        if (searchable && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}>
      {variant !== "inline" ? (
        <button
          type="button"
          disabled={disabled}
          ref={trigger}
          aria-expanded={!disabled && open}
          onClick={() => setOpen((v) => !v)}
          style={{
            ...roadsFieldBoxStyle(!disabled),
            justifyContent: "space-between",
            ...roadsFieldTextStyle,
            color: disabled ? "var(--roads-text-disabled)" : value ? "var(--roads-text-primary)" : "var(--roads-text-secondary)",
            cursor: disabled ? "default" : "pointer",
            textAlign: "left",
          }}
          data-testid={testId}
          aria-label={ariaLabel}
        >
          <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{selectedLabel || placeholder}</span>
          <ChevronDown style={{ width: 16, height: 16, flexShrink: 0, color: disabled ? "var(--roads-text-tertiary)" : "var(--roads-icon-dark)" }} />
        </button>
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen((v) => !v)}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
            background: "transparent",
            border: "none",
            padding: 0,
            cursor: "pointer",
            height: "20px",
            gap: "var(--roads-spacing-component-xs)",
          }}
          data-testid={testId}
          aria-label={ariaLabel}
        >
          <span
            className="label-strong"
            style={{
              flex: 1,
              textAlign: "left",
              color: "var(--roads-text-primary)",
              lineHeight: "20px",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {selectedLabel || value || placeholder}
          </span>
          <ChevronDown style={{ width: 16, height: 16, flexShrink: 0, color: "var(--roads-icon-dark)" }} />
        </button>
      )}

      {open && !disabled && (
        <div
          style={{
            position: "absolute",
            ...(openUpward ? { bottom: "calc(100% + 4px)" } : { top: "calc(100% + 4px)" }),
            left: 0,
            minWidth: "100%",
            zIndex: 50,
            backgroundColor: "var(--roads-bg-primary)",
            borderRadius: "var(--roads-radius-2xs)",
            boxShadow: "0px 8px 16px rgba(39,51,51,0.24)",
            padding: "var(--roads-spacing-component-xs)",
            display: "flex",
            flexDirection: "column",
            gap: "var(--roads-spacing-component-xs)",
            maxHeight: 400,
            overflowY: "auto",
          }}
        >
          {searchable && <RoadsFieldBox editable leading={<Search size={16} aria-hidden />} style={{ borderColor: "var(--roads-border-brand)" }}>
            <input autoFocus aria-label={`Search ${ariaLabel ?? "options"}`} style={roadsFieldInputStyle}
              value={query} onChange={event => setQuery(event.target.value)}
              onKeyDown={event => {
                if (event.key === "ArrowDown" || event.key === "Enter") {
                  event.preventDefault();
                  const first = firstOption.current;
                  if (event.key === "Enter") first?.click();
                  else first?.focus();
                }
              }} />
          </RoadsFieldBox>}
          {searchable && !filtered.length && <span className="body-100" role="status">No results</span>}
          {filtered.map((opt) => {
            const isSelected = value === opt.value;
            return (
              <button
                key={opt.value}
                ref={searchable && opt === filtered[0] ? firstOption : undefined}
                type="button"
                className={isSelected ? "label-strong" : "body-100"}
                onClick={() => { onChange(opt.value); setOpen(false); if (searchable) trigger.current?.focus(); }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  width: "100%",
                  textAlign: "left",
                  padding: "14px 12px",
                  background: "none",
                  border: "none",
                  borderRadius: "var(--roads-radius-2xs)",
                  cursor: "pointer",
                  color: isSelected ? "var(--roads-text-brand)" : "var(--roads-text-primary)",
                  whiteSpace: "nowrap",
                }}
                onMouseEnter={(e) => {
                  if (!isSelected) e.currentTarget.style.backgroundColor = "var(--roads-bg-light)";
                }}
                onMouseLeave={(e) => {
                  if (!isSelected) e.currentTarget.style.backgroundColor = "transparent";
                }}
                data-testid={testId ? `${testId}-option-${opt.value.toLowerCase().replace(/[\s\/]+/g, "-")}` : undefined}
              >
                <span>{opt.label}</span>
                {isSelected && (
                  <Check style={{ width: 20, height: 20, color: "var(--roads-text-brand)", flexShrink: 0, marginLeft: 8 }} />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
