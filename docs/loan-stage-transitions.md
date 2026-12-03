# Loan Stage Transitions — What Moves a Loan Forward

This guide lists what must be saved on a loan before the prototype moves it to the next stage on its own. It reflects the current code (December 3, 2026).

## How stage changes work

- **Automatic moves happen when a change is saved.** After every accepted save, the server checks the loan's *current* stage against the requirements below. If they are all met, it moves the loan forward **one stage**.
- **One stage per save.** If a loan already meets the requirements for two stages in a row, the first save moves it one stage, and the next save moves it again.
- **Only saved data counts.** Unsaved edits, open drafts, and values on screen that haven't been saved are ignored.
- **Manual override.** Clicking the first and last chevrons in the stage bar move a loan backward or forward one stage, whether or not the requirements are met.
- **Pre-Approval and Loan Setup** exist in the stage list but are hidden from the stage bar, and no rule moves a loan into them.

## Stage-by-stage requirements

### 1. Customer Application → Decisioning

| Requirement | Where it happens |
|---|---|
| Blend import is run | Prototype admin controls → **Blend import** |

This is the only automatic way to leave Customer Application. It does not depend on any fields the user enters.

### 2. Decisioning → Loan Finalization

All of the following must be saved:

| Requirement | Field / action | Where it happens |
|---|---|---|
| Intent to Proceed | **Intent to Proceed** checkbox checked and saved | Origination → Loan Details |
| Loan Decision | **Decision Loan** clicked (requires a successful **Pull Credit** first) | Decisioning → Decisioning Summary |
| Decision Letter generated | **Generate Decision Letter** | Decisioning → Decisioning Summary |
| Decision Letter delivered | **Deliver Decision Letter** | Decisioning → Decisioning Summary |
| Title ordered | **Order Title** (step 1 of 3) | Origination → Collateral |
| Evaluation ordered | **Order Evaluation** (step 1 of 3) | Origination → Collateral |
| At-App Disclosures generated | **Generate At-App Disclosures** | Documents → Disclosures → At-App Disclosures |
| At-App Disclosures delivered | **Deliver At-App Disclosures** | Documents → Disclosures → At-App Disclosures |
| Loan Estimate generated | **Generate Loan Estimate** | Documents → Disclosures → Loan Estimate |
| Loan Estimate delivered | **Deliver Loan Estimate** | Documents → Disclosures → Loan Estimate |

Notes:
- **Pull Credit** needs at least one named borrower, and any open edits must be saved or discarded first.
- At-App Disclosures appear in the checklist as **Early Disclosures**.
- Only the *first* Title and Evaluation steps are needed here. All three steps are needed for the next transition.

### 3. Loan Finalization → Closing

| Requirement | Field / action | Where it happens |
|---|---|---|
| Title Work complete | **Order Title**, **Submit Title**, **Review Title** (all 3) | Origination → Collateral |
| Appraisal Evaluation complete | **Order Evaluation**, **Complete Evaluation**, **Deliver Evaluation** (all 3) | Origination → Collateral |
| Rate locked | **Rate Lock** confirmed | Origination → Product & Pricing |
| Closing Disclosure delivered | At least one Closing Disclosure **generated and delivered** | Documents → Closing Documents → Closing Disclosure |

Note: Locking or changing the rate re-opens the Loan Estimate (a new TRID cycle). That does not move the loan backward, but the Loan Estimate will need to be generated and delivered again.

### 4. Closing → Booking

| Requirement | Field / action | Where it happens |
|---|---|---|
| Closing Date | Valid date entered and saved | Closing & Booking → Closing |
| Disbursement Date | Valid date, **on or after** the Closing Date, saved | Closing & Booking → Closing |
| Pre-closing review | **Pre-closing review complete** checkbox checked and saved | Closing & Booking → Closing |
| Wire requested | **Wire Request** clicked | Closing & Booking → Closing |
| Closing Package generated | **Generate Closing Package** | Documents → Closing Documents → Closing Package |

Delivering the Closing Package is **not** required.

### 5. Booking → Loan Certification

| Requirement | Field / action | Where it happens |
|---|---|---|
| Loan booked | **Book Loan** finishes ("Loan successfully booked") | Closing & Booking → Booking |

### Loan Certification

This is the final stage; no rule moves a loan past it.

## Things that do *not* affect stage

- TRID and ECOA chips (they track their own requirements but never block or move a stage).
- Fees, assets, liabilities, income, and contacts, apart from what Blend import fills in.
- Withdrawal: a withdrawn loan keeps its stage and stays visible.

## Resets

- **Salesforce opportunity reset** returns the loan to its original Salesforce data, including the stage it had when it was created (normally **Customer Application**).
- **Checklist data reset** clears task progress, generated documents, credit, and rate locks, and returns the loan to **Customer Application**. Application data is kept.
- **Reset TRID Data / Manually Trigger TRID** clear the Loan Estimate tasks only; they do not change the stage.
