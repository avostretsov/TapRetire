# TapRetire UX Design Notes

## Why this document exists
Requirements evolve quickly. This document captures interaction patterns, visual hierarchy, and copy intent so future edits stay consistent.

## Primary User Questions
1. What is available penalty-free now?
2. What becomes available next automatically?
3. What requires action from me?
4. What requires waiting for age/status gates?

## Information Architecture
- Home
  - Available today
  - Additional available in 1 year (only if > 0)
  - Available by age 59.5
  - Conversion 5-year windows (locked = part taxed at conversion)
  - Conditional availability (action available now)
  - Conditional Rule of 55 (wait-state)
- Breakdown
  - Opened by tapping a card
  - Account-level and lot-level breakdown
  - CTA to Settings if employment status affects calculations
- Settings
  - Employment status toggles (low-frequency controls)
  - Taxable conversion portion inputs for conversion-related lots (with inline "How to find" helper)
  - Tracked accounts inventory

## Visual Hierarchy Rules
- Highest emphasis:
  - Available today (strong green)
- Medium emphasis:
  - Scheduled unlock timeline container (planning surface)
  - Individual scheduled cards transition to green only within 12 months
- Lower emphasis:
  - Age 59.5 card (muted distant-future style)
  - Rule of 55 wait-state card (proximity signaled, not immediate action)

## Color Semantics
- Green means immediate availability or near-term practical readiness.
- Neutral/slate means distant horizon or informational context.
- Rule of 55 uses 6 levels:
  - Tier 0: neutral when >5 years away
  - Tiers 1-5: progressively greener as age 55 approaches

## Interaction Patterns
- All major amount cards are tappable to open breakdown screens.
- Low-frequency/high-impact controls are moved to Settings to prevent accidental flips.
- Breakdowns should avoid unrelated controls and stay analysis-focused.

## Copy Guidelines
Use explicit, plain labels:
- "Automatic" for events that do not require new action.
- "Action available now" for user-contingent scenarios.
- "Wait-state" for scenarios gated by age/employment timing.
- Avoid labels that imply immediate liquidity when not true.

## UX Guardrails
- Never aggregate in ways that hide earnings-vs-basis treatment.
- Hide empty actionable boxes (for example, additional in 1 year when zero).
- Prefer date-specific cards to broad future buckets when dates differ.

## Wireframe (text)
Home
- [Available today]
- [Additional in 1 year]*
- [Available by age 59.5]
- [Conversion 5-year windows (locked = part taxed at conversion)]
  - [Unlock card A]
  - [Unlock card B]
- [Conditional availability: action now]
- [Conditional Rule of 55: wait-state]
- [Data caveats / maturity checks]

*Rendered only when non-zero.

## Next UX Enhancements
- Dynamic data-source badges (modeled vs CSV-imported) across Home, Breakdown, and Settings.
- Dedicated timeline view with chronological events and assumptions.
- Optional reminders/checklist for action-available-now scenarios.
