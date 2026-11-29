# TapRetire Early-Retirement Bridge Spec

Status: draft, 2026-10-20. Supersedes the "Purpose" framing in [TECH_SPEC.md](TECH_SPEC.md) once implemented;
existing calculation rules there stay in force unless a rule below replaces them.

## Purpose
TapRetire answers one question:

**If I stop working on a target date, how much can I reach without the 10% early-withdrawal penalty in each
year until age 59½, and where does it come from?**

The app shows penalty-free capacity per year by source. It does not estimate income tax, recommend
investments or tell the user what to do. Every source is labelled as tax-free or taxable so the user can take
that to a tax professional.

## Bridge sources
| Source | What it is | Penalty-free when | Taxable? |
| --- | --- | --- | --- |
| Roth basis | Roth IRA regular contributions, Roth 401k basis rolled to a Roth IRA, conversions per ordering rule | Contributions: anytime. Conversions: see B2 | No |
| Ladder rungs | Planned conversions of pre-tax money to Roth | Jan 1 of conversion year + 5 | Taxed in the conversion year, not when withdrawn |
| Rule of 55 | Balance left in the plan of an employer separated from in or after the year of turning 55 | From separation | Yes |
| SEPP (72(t)) | Fixed annual payments from an IRA (or a plan after separation) | Each payment, while the series is unbroken | Yes |
| Taxable savings | Brokerage and cash outside retirement accounts (optional single number) | Anytime | Gains only; out of scope |

Everything else (Roth earnings, pre-tax money not assigned to a path) is shown as "locked until 59½".

## Inputs
- Profile: date of birth, target retirement date `R` (required), public-safety employee flag (age 50 instead of 55).
- Annual spending need in today's dollars (optional; enables the funded check, B11).
- Accounts and lots: the existing `AccessLot` model, entered by the user (see Phase 0).
- Per employer plan: separation date (defaults to `R`), allows Rule-of-55 withdrawals, allows partial
  withdrawals (many plans only allow a lump sum), rolled-in funds eligible.
- Pre-tax path per pre-tax lot: `stay-in-plan` (Rule of 55), `sepp`, `ladder`, or `locked` (default).
- Roth 401k path per Roth 401k lot: `roll-to-roth-ira` (default) or `stay-in-plan`.
- Ladder plan: list of `{ year, amount, sourceAccountId }` conversions. May include years before `R`.
- SEPP plan (optional): `{ sourceAccountId, startDate, balance, interestRate }`.
- Taxable savings balance (optional).

## Calculation rules
Tags follow the change-control rule in TECH_SPEC (baseline, automatic, conditional, settings).

B1. [baseline] The timeline has one row per calendar year from the year of `R` through the year of the 59½
date. The first and last rows are partial and say so. All amounts are in today's dollars; v1 assumes no
investment growth and says so in the UI.

B2. [automatic] Roth capacity follows the IRS ordering rules (Pub 590-B), aggregated across all Roth IRAs:
1. Regular contributions, including Roth 401k basis rolled into a Roth IRA (Treas. Reg. 1.408A-10).
2. Conversions and non-Roth rollovers, oldest calendar year first. Within one year, the part taxed at
   conversion comes out before the untaxed part.
3. Earnings (locked until 59½; never bridge capacity).

Penalty-free Roth capacity on date D = all regular contributions, plus conversion years walked oldest first,
stopping at the first year whose taxed part is still inside its window (D < Jan 1 of that year + 5). That year
and every later year are unreachable without penalty until the window ends.

Implemented 2026-10-20 as TECH_SPEC rule 11, replacing the earlier per-lot split.

B3. [conditional] Each ladder conversion `{ year Y, amount A }` adds A to Roth capacity on Jan 1 of Y+5,
subject to B2 ordering. The UI marks "ladder gap" years (from `R` until the first rung opens) that other
sources must cover. Conversions planned while still working get a warning that they add to earned income.

B4. [conditional] Rule of 55 applies to a plan when all of these hold:
- the separation date from that employer is on or after Jan 1 of the calendar year the user turns 55
  (50 for public safety),
- the plan allows the withdrawals (`allowsRule55Withdrawals`),
- the money is still in that plan (a lot on the `stay-in-plan` path). Money rolled to an IRA loses it.
Rolled-in balances count only with `allowsRule55OnRolledInFunds`. If the plan does not allow partial
withdrawals, the UI warns that the whole balance comes out at once.

Calendar-year test implemented 2026-10-20 (TECH_SPEC rule 8); the public-safety age 50 is not modeled yet.

B5. [conditional] SEPP v1 supports the fixed amortization method only:
- payment = B × r / (1 − (1 + r)^−n), with B the starting balance, r the interest rate and n the Single Life
  Table life expectancy (Treas. Reg. 1.401(a)(9)-9) at the user's age in the first payment year,
- r must not exceed the greater of 5% or 120% of the federal mid-term rate for either of the two months before
  the first payment (Notice 2022-6); the UI asks the user to enter the mid-term rate,
- the series must run until the later of 5 years after the first payment or the 59½ date; the UI shows that
  end date, which can fall after 59½,
- a plan source requires separation from that employer before the first payment; an IRA source does not,
- changing the payment ends the exception and triggers the 10% on all prior payments plus interest; the UI
  says this every time the SEPP is shown.
The life expectancy table is stored in code and tested against the regulation's values.

B6. [baseline] Taxable savings are capacity from `R` onward and are tagged "outside retirement accounts".

B7. [settings] Each pre-tax lot has exactly one path. Ladder amounts per source account and the SEPP balance
cannot exceed that account's balance assigned to the path. Violations block the timeline with a clear message.

B8. [baseline] Contingent/unvested lots are excluded (unchanged). Lots in a current-employment plan become
eligible on that plan's separation date instead of being excluded outright.

B9. [baseline] Roth 401k basis counts toward Roth capacity from the separation date only on the
`roll-to-roth-ira` path. On `stay-in-plan`, distributions are pro-rata basis and earnings, so it counts only
through Rule of 55 (B4) or at 59½.

B10. [baseline] Capacity is cumulative: each row shows (a) pool available at the start of the year by source
(Roth, Rule of 55, taxable savings) and (b) flows received in that year (SEPP payments).

B11. [conditional] Funded check, when a spending need is set: cumulative capacity versus cumulative need from
`R`. The first year where need exceeds capacity is flagged as a shortfall, with the gap amount. v1 does not
simulate draw order or taxes; it checks capacity only.

## UX
- **Bridge** becomes the first screen:
  - target retirement date picker at the top,
  - one stacked bar per year by source, with a 59½ marker, ladder-gap shading and shortfall marker,
  - a "locked until 59½" total below the chart,
  - tapping a year opens a breakdown by source and lot (reuses BreakdownScreen).
- **Today** keeps the current Home cards (available today, 59½, conversion windows, Rule of 55 status).
- **Plan** screen: ladder editor (rows of year + amount + source), SEPP calculator, pre-tax path per lot,
  per-plan separation dates and Rule-of-55 toggles.
- Copy follows UX_DESIGN.md: "Automatic", "Action required", "Wait-state", and every taxable source is
  labelled "taxable when withdrawn" or "taxed when converted".

## Phases
0. Done (2026-10-20): user data entry and local persistence for profile, accounts and lots. `demoData`
   is now a demo and test fixture.
1. Domain engine: `buildBridgeTimeline(profile, lots, plans, ladder, sepp, options)` implementing B1–B4,
   B6–B10, plus the B2 ordering fix and B4 calendar-year fix, with tests.
2. Bridge screen with the timeline and target-date picker.
3. Ladder planner (B3) and pre-tax paths (B7).
4. SEPP calculator (B5).
5. Spending need and funded check (B11).

## Acceptance examples (demo data, DOB Mar 2, 1984; 59½ date Sep 2, 2043)
- `R` = Dec 31, 2038, separating from every employer that day: Rule of 55 is not available for any plan
  (55th-birthday year is 2039).
- `R` = Jan 2, 2039: Rule of 55 applies to plans with `allowsRule55Withdrawals`, even though the 55th
  birthday is Mar 2, 2039.
- A ladder conversion in 2031 opens on Jan 1, 2036; a 2038 conversion opens on Jan 1, 2043, eight months
  before 59½.
- A partly taxed 2026 conversion ($7,000, $150 taxed) blocks the whole 2026 year and every later conversion
  year from Roth capacity until Jan 1, 2031.
- A SEPP started in 2040 runs until 2045 (5 years), past the 59½ date.

## Out of scope (v1)
- Income tax, bracket and ACA subsidy estimates.
- Investment growth and inflation.
- SEPP RMD and annuitization methods; joint life tables.
- Other 10% exceptions (disability, medical, first home, birth/adoption, emergency).
- HSAs, annuities, pensions, Social Security.

## Open questions (defaults in brackets)
1. Include taxable savings as a source? [yes, optional single number]
2. Growth assumption? [none in v1, shown as an explicit assumption]
3. One separation date for all employers or per plan? [per plan, defaulting to `R`]
4. Bridge replaces Home as the first screen? [yes, Home becomes the Today tab]
