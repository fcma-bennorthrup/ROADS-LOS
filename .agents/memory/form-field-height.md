---
name: Shared form field size
description: All labeled form fields use one shared 40px field component; don't reintroduce per-page field box styles.
---
Every labeled form field (text, currency, date, dropdown, multi-select, read-only) uses the shared ROADS field box, which is 40px tall (Figma text-input: 16px label, 8px gap, 40px box).

**Why:** The user saw fields of different heights (38/42/44/46px) on Loan Details and asked for "the same size across the application… all the same component" (Dec 2026).

**How to apply:** New fields should be built from the shared field helpers. Don't hand-roll border/padding/height styles per page. Search boxes and textareas are not included.

The disabled text rule includes read-only values, even when rendered as plain text (including Collateral Owner), but not the labels above them.

**Why:** The user approved matching Almanac disabled input text for both disabled controls and read-only fields, superseding the earlier dark read-only treatment. Keep the semantic disabled token distinct from tertiary text even when both use the same gray.
