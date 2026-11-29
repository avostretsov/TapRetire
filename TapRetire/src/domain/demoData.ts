// A made-up person used for "Explore with demo data" and for tests.
// Names, employers, providers and amounts are fictional.
import {
  AccessLot,
  calculateConversionWindowEndDate,
  EmploymentPlan,
  RetirementProfile,
  RothIraAccount,
} from './penaltyFree';
import { TaxInputs } from './federalTax';
import { ProRataInput } from './proRataAlert';
import { IraAccount, toRothIraAccounts } from './accounts';

export const demoProfile: RetirementProfile = {
  personId: 'demo',
  displayName: 'Jordan',
  dateOfBirth: new Date(1984, 2, 2),
};

// Age 59.5 is Sep 2, 2043; Roth IRA earnings and pre-tax money open then.
const AGE_59_5 = new Date(2043, 8, 2);

export const demoLots: AccessLot[] = [
  {
    id: 'harbor-roth-contribution-2023',
    iraAccountId: 'harbor-roth-ira',
    label: 'Harbor Roth IRA contribution (2023)',
    amount: 6000,
    availableOn: new Date(2024, 1, 9),
    source: 'Roth IRA contribution',
  },
  {
    id: 'harbor-roth-ira-earnings-current',
    label: 'Harbor Roth IRA earnings (current balance delta)',
    amount: 2400,
    availableOn: AGE_59_5,
    source: 'Roth IRA earnings',
    iraAccountId: 'harbor-roth-ira',
    isRothIraEarnings: true,
  },
  {
    id: 'summit-bd-conversion-2024',
    iraAccountId: 'summit-roth-ira',
    label: 'Summit backdoor Roth conversion (2024)',
    amount: 6500,
    convertedOn: new Date(2024, 11, 30),
    availableOn: calculateConversionWindowEndDate(new Date(2024, 11, 30)),
    source: 'Roth conversion',
    taxableConversionPortion: 0,
  },
  {
    id: 'summit-bd-conversion-2025',
    iraAccountId: 'summit-roth-ira',
    label: 'Summit backdoor Roth conversion (2025 contribution, converted Jan 2026)',
    amount: 6500,
    convertedOn: new Date(2026, 0, 13),
    availableOn: calculateConversionWindowEndDate(new Date(2026, 0, 13)),
    source: 'Roth conversion',
    taxableConversionPortion: 0,
  },
  {
    id: 'summit-roth-ira-earnings-current',
    label: 'Summit Roth IRA earnings (current balance delta)',
    amount: 1150,
    availableOn: AGE_59_5,
    source: 'Roth IRA earnings',
    iraAccountId: 'summit-roth-ira',
    isRothIraEarnings: true,
  },
  {
    id: 'northwind-roth-401k-rollover-basis-2026',
    iraAccountId: 'lakeside-roth-ira',
    label: 'Northwind Roth 401k rolled to Lakeside Roth IRA: contributions',
    amount: 7500,
    availableOn: new Date(2026, 4, 5),
    source: 'Roth 401k rollover basis',
    notes: 'Part of a $9,300 Roth 401k rollover on May 5, 2026.',
  },
  {
    id: 'northwind-roth-401k-rollover-earnings-2026',
    iraAccountId: 'lakeside-roth-ira',
    label: 'Northwind Roth 401k rolled to Lakeside Roth IRA: earnings',
    amount: 1800,
    availableOn: AGE_59_5,
    source: 'Roth IRA earnings',
    isRothIraEarnings: true,
    notes: 'Rest of the $9,300 rollover; treated as Roth IRA earnings.',
  },
  {
    id: 'northwind-after-tax-rollover-2026-05',
    iraAccountId: 'lakeside-roth-ira',
    label: 'Northwind after-tax 401k final rollover to Lakeside Roth IRA',
    amount: 95,
    convertedOn: new Date(2026, 4, 5),
    availableOn: calculateConversionWindowEndDate(new Date(2026, 4, 5)),
    source: 'Mega backdoor rollover',
    taxableConversionPortion: 0,
  },
  {
    id: 'summit-northwind-pretax-conversion-2026',
    iraAccountId: 'summit-roth-ira',
    label: 'Northwind pre-tax 401k via Summit Traditional IRA, converted May 2026',
    amount: 120,
    convertedOn: new Date(2026, 4, 28),
    availableOn: calculateConversionWindowEndDate(new Date(2026, 4, 28)),
    source: 'Roth conversion',
    taxableConversionPortion: 120,
    notes: 'A small leftover pre-tax balance, rolled to a Traditional IRA and converted; all of it taxed.',
  },
  {
    id: 'lakeside-mbd-rollover-2026',
    label: 'Lakeside Roth IRA rollover from Northwind after-tax 401k (mega backdoor)',
    amount: 32000,
    convertedOn: new Date(2026, 0, 5),
    availableOn: calculateConversionWindowEndDate(new Date(2026, 0, 5)),
    source: 'Mega backdoor rollover',
    iraAccountId: 'lakeside-roth-ira',
    taxableConversionPortion: 0,
  },
  {
    id: 'lakeside-in-service-rollover-2025',
    label: 'Contoso after-tax 401k in-service rollovers to Lakeside Roth IRA (2025)',
    amount: 10000,
    convertedOn: new Date(2025, 11, 31),
    availableOn: calculateConversionWindowEndDate(new Date(2025, 11, 31)),
    source: 'In-service withdrawal rollover',
    iraAccountId: 'lakeside-roth-ira',
    taxableConversionPortion: 50,
    notes: 'All 2025 in-service rollovers combined; only the year matters for ordering. $50 of earnings taxed.',
  },
  {
    id: 'lakeside-in-service-rollover-2026',
    label: 'Contoso after-tax 401k in-service rollover to Lakeside Roth IRA (Jan 15, 2026)',
    amount: 400,
    convertedOn: new Date(2026, 0, 15),
    availableOn: calculateConversionWindowEndDate(new Date(2026, 0, 15)),
    source: 'In-service withdrawal rollover',
    iraAccountId: 'lakeside-roth-ira',
    taxableConversionPortion: 0,
  },
  {
    id: 'lakeside-roth-ira-earnings-current',
    label: 'Lakeside Roth IRA earnings (current balance delta)',
    amount: 1250,
    availableOn: AGE_59_5,
    source: 'Roth IRA earnings',
    iraAccountId: 'lakeside-roth-ira',
    isRothIraEarnings: true,
  },
  {
    id: 'contoso-roth-401k-rollover-basis-2026',
    iraAccountId: 'lakeside-roth-ira',
    label: 'Contoso Roth 401k rolled to Lakeside Roth IRA: contributions',
    amount: 8000,
    availableOn: new Date(2026, 4, 7),
    source: 'Roth 401k rollover basis',
    notes: 'Part of a $9,300 Roth 401k rollover after separation.',
  },
  {
    id: 'contoso-roth-401k-rollover-earnings-2026',
    iraAccountId: 'lakeside-roth-ira',
    label: 'Contoso Roth 401k rolled to Lakeside Roth IRA: earnings',
    amount: 1300,
    availableOn: AGE_59_5,
    source: 'Roth IRA earnings',
    isRothIraEarnings: true,
  },
  {
    id: 'fabrikam-rollover-from-contoso-2026',
    label: 'Fabrikam 401k rollover from Contoso 401k (pre-tax)',
    amount: 40000,
    availableOn: AGE_59_5,
    source: 'Pre-tax 401k',
    employmentPlanId: 'fabrikam-401k',
    notes: 'Pre-tax money rolled into the current employer plan, which allows a direct rollover to a Roth IRA.',
  },
  {
    id: 'fabrikam-pre-tax-401k-contribution-2025',
    label: 'Fabrikam pre-tax 401k contributions (2025)',
    amount: 2500,
    availableOn: AGE_59_5,
    source: 'Pre-tax 401k contribution',
    employmentPlanId: 'fabrikam-401k',
  },
  {
    id: 'fabrikam-pre-tax-401k-earnings-current',
    label: 'Fabrikam pre-tax 401k earnings (current balance delta)',
    amount: 450,
    availableOn: AGE_59_5,
    source: 'Pre-tax 401k earnings',
    employmentPlanId: 'fabrikam-401k',
  },
];

export const demoDataGaps = [
  'Contoso separation date is not recorded; the final distribution statement date is used.',
  'Confirm the taxed part of the 2025 in-service rollovers with the 1099-R, box 2a.',
  'Roth IRA earnings balances are estimates from earlier balance snapshots.',
];

export const demoEmploymentPlans: EmploymentPlan[] = [
  {
    id: 'northwind-401k',
    employerName: 'Acme Corp',
    providerName: 'Northwind',
    planType: '401k',
    status: 'terminated',
    allowsRolloverConversionToRoth: false,
    allowsRule55Withdrawals: false,
    allowsRule55OnRolledInFunds: false,
    terminationDate: new Date(2024, 11, 31),
  },
  {
    id: 'contoso-401k',
    employerName: 'Contoso',
    providerName: 'Bluepeak',
    planType: '401k',
    status: 'terminated',
    allowsRolloverConversionToRoth: false,
    allowsRule55Withdrawals: false,
    allowsRule55OnRolledInFunds: false,
    terminationDate: new Date(2026, 4, 7),
  },
  {
    id: 'fabrikam-401k',
    employerName: 'Fabrikam',
    providerName: 'Redwood',
    planType: '401k',
    status: 'current',
    allowsRolloverConversionToRoth: true,
    allowsRule55Withdrawals: true,
    allowsRule55OnRolledInFunds: false,
  },
];

export const demoProRataInput: ProRataInput = {
  traditionalIraPretaxBalance: 0,
};

export const demoTaxInputs: TaxInputs = {
  filingStatus: 'marriedJoint',
  incomeByYear: { 2026: 200000, 2027: 170000 },
};

export const demoIraAccounts: IraAccount[] = [
  {
    id: 'harbor-roth-ira',
    name: 'Harbor Roth IRA',
    type: 'Roth IRA',
    providerName: 'Harbor',
    firstTaxYear: 2023,
  },
  {
    id: 'summit-roth-ira',
    name: 'Summit Roth IRA',
    type: 'Roth IRA',
    providerName: 'Summit',
    firstTaxYear: 2024,
  },
  {
    id: 'lakeside-roth-ira',
    name: 'Lakeside Roth IRA',
    type: 'Roth IRA',
    providerName: 'Lakeside',
    firstTaxYear: 2026,
  },
  {
    id: 'summit-traditional-ira',
    name: 'Summit Traditional IRA',
    type: 'Traditional IRA',
    providerName: 'Summit',
  },
];

export const demoRothIraAccounts: RothIraAccount[] = toRothIraAccounts(demoIraAccounts);
