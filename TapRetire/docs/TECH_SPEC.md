# TapRetire Technical Spec

## Purpose
TapRetire answers: how much retirement money is penalty-free today, and what additional amounts become available over time.

## Product Principles
- Prioritize clarity over completeness.
- Separate automatic unlocks from action-required scenarios.
- Avoid misleading totals (especially around unvested and earnings treatment).
- Keep assumptions explicit in UI copy.

## Scope (Current)
- Penalty-free availability snapshots:
  - Available today
  - Additional available in 1 year (incremental)
  - Available by age 59.5
- Conversion 5-year windows (lot-based, date-based; only the taxed part is locked)
- Conditional scenarios:
  - Action-available-now conversion path
  - Rule of 55 wait-state path
- Employment status in Settings drives recalculation behavior.

## Core Domain Model
- RetirementProfile: person id, display name, DOB
- AccessLot:
  - id, label, amount, source, availableOn
  - optional flags: isContingent, employmentPlanId, rothIraAccountId, isRothIraEarnings
  - optional tax metadata: taxableConversionPortion (for Roth conversion recapture precision)
  - optional convertedOn: marks a Roth conversion (or rollover into a Roth IRA from a non-Roth source) and its date;
    availableOn is then the end of that conversion's 5-year window
- EmploymentPlan: id, employer, type, status
  - toggles: allowsRolloverConversionToRoth, allowsRule55Withdrawals, allowsRule55OnRolledInFunds
- RothIraAccount: id, label, firstTaxYear

## Calculation Rules (Current)
1. Contingent/unvested lots are excluded from baseline projections.
2. Lots tied to currently active employment plans are excluded from baseline projections.
3. Available today = sum of unlocked baseline lots as of now.
4. Additional available in 1 year = unlocked in 1-year snapshot minus unlocked today (incremental only).
5. Available by 59.5 = unlocked baseline lots at age 59.5 date.
6. Automatic backdoor timeline shows future Roth conversion lots by unlock date.
7. Action-required conversion scenario is separate from automatic timeline.
8. Rule of 55 scenario is wait-state and proximity-signaled. [conditional] A separation qualifies when it
  happens on or after Jan 1 of the calendar year the user turns 55 (BRIDGE_SPEC rule B4), not on the 55th
  birthday. A plan left before that date never qualifies for that plan's balance.
9. Rule of 55 rolled-in balances are included only when the employer plan has explicit
  `allowsRule55OnRolledInFunds` confirmation enabled.
10. [baseline] Roth 401k contribution basis is available penalty-free as soon as the employer plan is
  no longer current (modeled as separation + direct rollover to a Roth IRA). The age of the receiving
  Roth IRA does not gate it. Roth 401k earnings stay gated to age 59.5.
11. [automatic] Conversion lots (those with `convertedOn`) follow IRS ordering (BRIDGE_SPEC rule B2):
  - conversions are grouped by the calendar year they happened in and withdrawn oldest year first,
  - within a year, the part taxed at conversion comes out first,
  - a year with any taxed part (or an unknown taxableConversionPortion, treated as fully taxed) blocks every
    conversion of that year and of all later years until Jan 1 of that year + 5,
  - earlier years are never blocked by later ones,
  - from the 59.5 date, the recapture penalty no longer applies and every converted lot is available.
  Each lot is therefore available whole from max(convertedOn, end of the latest blocking window at or before
  its year), capped at the 59.5 date. The conversion windows card lists every conversion whose window is
  open, showing what is locked and why.
12. [automatic] Early-access cost: conversions held back by rule 11 are not penalty-free, but they can be
  reached now by withdrawing through the taxed part(s) first and paying 10% on those taxed amounts only.
  Home shows, under Available today, how much more is reachable now and the penalty that costs
  (10% of every taxed amount, converted by today, whose window is still open). A small taxed amount, such
  as a leftover pre-tax balance converted alongside backdoor money, therefore costs little to get past.
  Before 59.5 only; nothing is shown once nothing is held back.
13. [conditional] Conversion what-if: the action-required conversion card (rule 7) shows what converting its
  pre-tax amount would do to the rest of the Roth money, for a conversion this year (today) or next year
  (Jan 1). The converted amount is treated as fully taxed (it is pre-tax money). On the conversion date
  the card shows:
  - when the converted money itself is penalty-free (rule 11, normally Jan 1 of its year + 5),
  - penalty-free money before and after the conversion (rule 11: a taxed conversion blocks its own year
    and later years, so it can lower this only when that year had no taxed part yet),
  - the cost to reach the conversion money already held back, before and after (rule 12, counting only
    taxed amounts from years at or before the latest held-back year, since later years come out after it).
    Converting in a year that already holds back money puts the whole conversion ahead of that year's
    untaxed money; converting in a later year leaves the cost unchanged,
  - the amount added to that year's taxable income.
  Source: Treas. Reg. 1.408A-6, Q&A-8 (ordering by year, taxed part first) and Q&A-9; Pub 590-B.
14. [conditional] Conversion tax and partial conversion: the conversion card lets the user choose how much
  of the pre-tax amount to convert (all, or any part) and shows the federal income tax that amount adds.
  - Inputs, saved with the user's data: filing status, total income before converting for the year
    (wages after pre-tax 401k plus other income), and optional itemized deductions. Nothing is shown until
    filing status and that year's income are entered.
  - Taxable income before converting = income minus the larger of the standard deduction and itemized
    deductions. The tax shown is tax(after) minus tax(before), split by the rate each part falls in. Unused
    deduction absorbs the first part of a conversion at 0%.
  - The card shows the room left at the current rate and offers that amount as a one-tap partial conversion.
  - Rule 13 runs on the chosen amount, so the early-access cost reflects a partial conversion.
  - Flag only (no amount): income plus conversion passing the net investment income tax threshold
    ($250,000 joint, $125,000 married separate, $200,000 otherwise; IRC 1411(b), not indexed). The conversion
    is not itself investment income.
  - Tables: 2026 from Rev. Proc. 2025-32 (sections 4.01, 4.14); 2027 from Rev. Proc. 2026-35 (sections 4.01,
    4.15). A year with no published table uses the latest one and says so. Tests check the tables against
    the cumulative tax amounts the IRS prints.
  - Not modelled: state tax, capital-gain and qualified-dividend rates (all income is treated as ordinary),
    the additional standard deduction for age 65 or blindness, credits and phase-outs, ACA subsidies.

## Roth IRA 5-Year Cross-Check (IRS-Aligned)
- TapRetire distinguishes two separate Roth IRA 5-year concepts:
  - Qualified-distribution 5-year clock: starts with first tax year of any Roth IRA contribution for the person.
    It is one clock per person (Treas. Reg. 1.408A-6, Q&A-2), computed from the earliest `firstTaxYear` across
    tracked Roth IRAs; opening a new Roth IRA does not restart it. It only matters for earnings at or after 59.5,
    and only when the clock ends after the 59.5 date.
  - Conversion/rollover recapture 5-year clock: applies separately per conversion year and is relevant for early distributions before age 59.5.
- The age of a Roth IRA never gates penalty-free access to basis. It only decides whether earnings are a
  qualified (tax-free) distribution. The 10% penalty on earnings is gated by age 59.5, not by account age.
- Designated Roth (Roth 401k) rollovers into a Roth IRA are not conversions (Treas. Reg. 1.408A-10, Q&A-3/4):
  - the employee's contribution basis becomes regular Roth IRA contribution basis (first out, no tax or penalty),
  - the rest is treated as Roth IRA earnings,
  - time in the Roth 401k does not count toward the Roth IRA qualified-distribution clock.
- Non-qualified distribution ordering follows IRS structure at a planning level:
  - regular contributions first,
  - then conversion/rollover amounts (FIFO by year),
  - then earnings.
- Removed: an earlier rule flagged rollover-origin lots (`requiresRothIraMaturityForPenaltyFree`) as penalty
  exposure until the receiving Roth IRA was 5 years old. That rule was wrong and is no longer modeled.
- Per-conversion recapture (Pub 590-B): the 10% applies only to the part of a conversion that was includible in
  income at conversion, if withdrawn within 5 years of Jan 1 of the conversion year and before 59.5. A clean
  backdoor (Form 8606 line 18 = $0) has nothing locked. The taxed part matters when funds sat and grew before
  converting, when the pro-rata rule applies (pre-tax IRA balances on Dec 31), or for pre-tax conversions such as
  the conditional "convert now" scenario.
- The conversion clock runs from the year the conversion happens, not the contribution year it relates to.
- To tighten precision further, import/model data should include lot-level taxable conversion portion (Form 8606-aware inputs).

## Data Assumptions (Current)
The demo data (`src/domain/demoData.ts`) is a made-up person used for the welcome screen's demo and for tests:
- Backdoor conversions are conversion lots (Dec 30, 2024 and Jan 13, 2026) with $0 taxed at conversion; their
  5-year windows end Jan 1, 2029 and Jan 1, 2031.
- Roth IRA earnings are separate lots and never count as basis.
- Roth 401k contribution basis rolled to a Roth IRA is dated to the rollover and gated only by
  current-employment status; it assumes a direct rollover.
- The current employer plan is split into rolled-in pre-tax money, pre-tax contributions and an earnings
  delta, and its baseline availability is gated by current-employment status.

## UI Semantics
- Available today: strongest positive emphasis.
- Conversion 5-year windows: planning surface showing the locked (taxed) amount and window end, not immediate-availability signal.
- Scheduled unlock card color behavior:
  - neutral if unlock > 12 months
  - gradually greener from 12 months to 1 month
- Age 59.5 card: distant-future muted emphasis.
- Rule of 55 card: 5-step planning signal by proximity to age 55 (neutral when >5 years away).
- Rule of 55 info panel includes a plan-admin checklist for plan-specific verification
  (base eligibility, rolled-in source treatment, source restrictions, timing, and 1099-R coding).

## Navigation
- Home screen: summary, timelines, conditional cards, links.
- Breakdown screen: account-level lot breakdown for tapped card.
- Welcome screen: date of birth, then start empty or explore demo data.
- Account and lot editors: add/edit/delete IRAs, employer plans and lots. Lot kinds set the date rule
  (contribution date, conversion date + 5-year window, or the 59.5 date).
- Settings screen:
  - employment status toggles
  - tracked account inventory with account type and Roth IRA maturity metadata

## Known Constraints
- No backend. Profile, accounts, plans and lots are entered by the user and stored on the device
  (AsyncStorage key `tapretire.user-data.v1`, dates as YYYY-MM-DD). The demo data set (`demoData`) is a
  fixture loaded only from the welcome screen.
- CSV import and modeled data coexist; provenance is currently modeled in Settings only.
- Legal/tax outcomes are educational and assumption-dependent.
- Lot-level taxable conversion portions are optional; missing values lock the whole conversion until its window ends.

## Open Items
- Dynamic source provenance across all screens (Modeled vs Imported CSV).
- More robust account metadata model (open date for all accounts, not just Roth IRA first tax year).
- Explicit scenario simulation controls for separation-date and conversion-date planning.
- Richer documentation for tax treatment by lot type.

## Change Control
For each new requirement:
1. Add requirement in docs before implementation.
2. Tag it as one of: baseline, automatic, conditional, or settings.
3. Record assumptions and user-visible copy.
4. Add/update tests for calculation-impacting changes.
