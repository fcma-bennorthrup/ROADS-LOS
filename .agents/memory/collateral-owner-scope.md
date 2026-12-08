---
name: Collateral owner multi-select scope
description: Approved behavior and storage rules for selecting multiple collateral owners on the Collateral page.
---
Collateral Owner is a multi-select of the loan's borrowers only. Non-borrowing spouses and business entities (shown in Figma samples/annotation) are deferred because the app stores no such data. Several selections display "Collateral Owner / N" in both edit and read-only states.

**Why:** User chose these options on 2026-12-08 when building the Figma "Collateral Owner" screens.

**How to apply:** The saved list is authoritative; the legacy single-owner field mirrors the first selection so older loans and readers keep working. Leave the Trigger TRID template unchanged; its snapshot must stay identical to the original template.
