import type { CSSProperties, InputHTMLAttributes, ReactNode } from "react";

/**
 * Shared form-field box from the ROADS design system text-input
 * (Figma: 16px label, 8px gap, 40px field). Every labeled field — text,
 * currency, date, dropdown, read-only — renders its box through these
 * helpers so heights and states stay identical across the app.
 */
export const ROADS_FIELD_HEIGHT = 40;

/** Bordered 40px box. `editable` false is the read-only/disabled look. */
export function roadsFieldBoxStyle(editable: boolean): CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    gap: "var(--roads-spacing-component-xs)",
    width: "100%",
    minWidth: 0,
    height: ROADS_FIELD_HEIGHT,
    boxSizing: "border-box",
    padding: "0 var(--roads-spacing-component-m)",
    color: editable ? "var(--roads-text-primary)" : "var(--roads-text-disabled)",
    backgroundColor: editable ? "var(--roads-bg-primary)" : "var(--roads-bg-light)",
    border: `1px solid ${editable ? "var(--roads-border-dark)" : "var(--roads-border-subtle)"}`,
    borderRadius: "var(--roads-radius-2xs)",
  };
}

/** Field value text (Figma body/100-20-strong). */
export const roadsFieldTextStyle: CSSProperties = {
  fontFamily: "var(--roads-font-family)",
  fontSize: 16,
  fontWeight: 600,
  lineHeight: "20px",
  color: "var(--roads-text-primary)",
};

/** A bare input that fills a field box. */
export const roadsFieldInputStyle: CSSProperties = {
  ...roadsFieldTextStyle,
  flex: 1,
  width: 0,
  minWidth: 0,
  height: 20,
  padding: 0,
  border: "none",
  outline: "none",
  background: "transparent",
};

export function RoadsFieldLabel({ children }: { children: ReactNode }) {
  return (
    <span className="label-strong" style={{ color: "var(--roads-text-primary)", lineHeight: "16px" }}>
      {children}
    </span>
  );
}

/** Label above a control, 8px apart. */
export function RoadsField({
  label, children, width, flex, minWidth, testId,
}: {
  label: ReactNode;
  children: ReactNode;
  width?: CSSProperties["width"];
  flex?: CSSProperties["flex"];
  minWidth?: CSSProperties["minWidth"];
  testId?: string;
}) {
  return (
    <div
      className="flex flex-col"
      style={{ width, flex, minWidth: minWidth ?? 0, gap: "var(--roads-spacing-component-xs)" }}
      data-testid={testId}
    >
      <RoadsFieldLabel>{label}</RoadsFieldLabel>
      {children}
    </div>
  );
}

export function RoadsCurrencyAdornment() {
  return <span aria-hidden="true" style={{ ...roadsFieldTextStyle, flexShrink: 0, color: "inherit" }}>$</span>;
}

/** The field box itself: optional leading/trailing adornments around an input or a read-only value. */
export function RoadsFieldBox({
  editable, leading, trailing, children, style, testId,
}: {
  editable: boolean;
  leading?: ReactNode;
  trailing?: ReactNode;
  children: ReactNode;
  style?: CSSProperties;
  testId?: string;
}) {
  return (
    <div style={{ ...roadsFieldBoxStyle(editable), ...style }} data-testid={testId}>
      {leading}
      {children}
      {trailing}
    </div>
  );
}

/** Read-only value text, truncated to one line. */
export function RoadsFieldValue({ children, muted }: { children: ReactNode; muted?: boolean }) {
  return (
    <span style={{
      ...roadsFieldTextStyle,
      flex: 1,
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      color: muted ? "var(--roads-text-tertiary)" : "inherit",
    }}>
      {children === "" || children == null ? "\u00A0" : children}
    </span>
  );
}

/** Text or currency input inside a field box; renders the read-only box when not editable. */
export function RoadsTextInput({
  value, displayValue, editable, onChange, currency, trailing, testId, boxTestId, inputProps,
}: {
  value: string;
  displayValue?: string;
  editable: boolean;
  onChange?: (value: string) => void;
  currency?: boolean;
  trailing?: ReactNode;
  testId?: string;
  boxTestId?: string;
  inputProps?: Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "style">;
}) {
  return (
    <RoadsFieldBox editable={editable} leading={currency ? <RoadsCurrencyAdornment /> : undefined}
      trailing={trailing} testId={boxTestId}>
      {editable ? (
        <input
          type="text"
          {...inputProps}
          value={value}
          onChange={event => onChange?.(event.target.value)}
          style={roadsFieldInputStyle}
          data-testid={testId}
        />
      ) : <RoadsFieldValue>{displayValue ?? value}</RoadsFieldValue>}
    </RoadsFieldBox>
  );
}
