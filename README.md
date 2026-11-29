# TapRetire

[![CI](https://github.com/avostretsov/TapRetire/actions/workflows/ci.yml/badge.svg)](https://github.com/avostretsov/TapRetire/actions/workflows/ci.yml)

A React Native app that answers one question for people planning early retirement:
**how much of my retirement money can I reach today without the 10% early-withdrawal penalty, and when does
the rest unlock?**

It tracks every contribution, rollover and Roth conversion as a dated "lot" and applies the IRS ordering rules
to them, so backdoor and mega backdoor Roth money, Roth 401k rollovers and pre-tax money each unlock on the
right date. A conversion planner shows what converting pre-tax money would cost in federal tax and how it would
change access to the money already converted.

<p>
  <img src="docs/screenshots/today.jpg" width="300" alt="Penalty-free money today, by age 59½, and conversions still in their 5-year windows" />
  <img src="docs/screenshots/planner.jpg" width="300" alt="Conversion planner with federal tax by bracket" />
</p>

*Screenshots use the built-in demo data, a made-up person.*

## What it does

- **Penalty-free today, in a year, and at 59½**, from lot-level data.
- **Roth withdrawal ordering** per Treas. Reg. 1.408A-6 Q&A-8: contributions first, then conversions oldest year
  first, with the taxed part of each year first. A taxed conversion holds back its own year and later years
  until its 5-year window ends.
- **Early-access cost**: how much held-back conversion money can be reached now and the 10% penalty that costs.
- **Conversion planner**: convert all or part, this year or next January, with federal tax split by bracket
  (2026 and 2027 IRS tables, all filing statuses), a one-tap amount that stays in the current bracket, and a
  flag for the 3.8% net investment income tax threshold.
- **Rule of 55**, the Roth IRA qualified-distribution clock and a pro-rata (backdoor Roth) alert.
- **Your own data stays on the device**: accounts, plans and lots are entered in the app and saved locally.

## How it is built

- Expo / React Native, TypeScript, Jest, ESLint and Prettier.
- All tax and access rules live in plain functions in [`TapRetire/src/domain`](TapRetire/src/domain), with
  no UI code, so they are tested directly.
- Every rule is written down first in [`TECH_SPEC.md`](TapRetire/docs/TECH_SPEC.md) with its IRS source
  (regulation, publication or revenue procedure), then implemented and tested. Tax tables are checked in tests
  against the cumulative amounts the IRS prints.
- The next feature, a year-by-year early-retirement bridge plan, is specified in
  [`BRIDGE_SPEC.md`](TapRetire/docs/BRIDGE_SPEC.md).

## Testing approach

- **Spec first.** Each tax or access rule is written in [`TECH_SPEC.md`](TapRetire/docs/TECH_SPEC.md) with its
  IRS source before any code, and the tests are built from that spec.
- **Rules tested without the UI.** The domain functions are pure, so every rule is tested directly: 50 Jest tests
  across 6 suites cover Roth ordering, 5-year windows, federal tax brackets, the pro-rata alert, CSV import and
  saved data.
- **Checked against the source.** Tax tables are tested against the cumulative amounts the IRS prints, not against
  numbers worked out by the code.
- **Every push is gated.** CI runs type checks, lint and the full test suite on every push and pull request.
- **Next:** end-to-end tests of the main screens once the bridge plan lands and the UI settles.

## Run it

```bash
cd TapRetire
npm install
npm test
npm run start:sim   # then open in the iOS simulator with Expo Go
```

## Status

Early and in active development. Not built yet: state income tax, the bridge plan, SEPP (72(t)) payments,
and capital-gain rates in the tax estimate.

## Disclaimer

TapRetire gives educational planning estimates. It is not tax, legal or investment advice.
