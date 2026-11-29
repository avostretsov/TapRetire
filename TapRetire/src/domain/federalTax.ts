// Federal income tax on a Roth conversion (TECH_SPEC rule 14).
// Bracket tables are copied from the IRS yearly inflation revenue procedures; add a year by adding a table.

export type FilingStatus = 'single' | 'marriedJoint' | 'marriedSeparate' | 'headOfHousehold';

export const FILING_STATUS_LABELS: Record<FilingStatus, string> = {
  single: 'Single',
  marriedJoint: 'Married joint',
  marriedSeparate: 'Married separate',
  headOfHousehold: 'Head of household',
};

export type TaxInputs = {
  filingStatus: FilingStatus;
  // Total income before any conversion (wages after pre-tax 401k, plus other income), by tax year.
  incomeByYear: Record<number, number>;
  // Used only when larger than the standard deduction.
  itemizedDeductions?: number;
};

type FederalTaxTable = {
  source: string;
  standardDeduction: Record<FilingStatus, number>;
  // Taxable income where the 12, 22, 24, 32, 35 and 37% rates start.
  thresholds: Record<FilingStatus, [number, number, number, number, number, number]>;
};

const RATES = [0.1, 0.12, 0.22, 0.24, 0.32, 0.35, 0.37];

export const FEDERAL_TAX_TABLES: Record<number, FederalTaxTable> = {
  2026: {
    source: 'Rev. Proc. 2025-32, sections 4.01 and 4.14',
    standardDeduction: { single: 16100, marriedJoint: 32200, marriedSeparate: 16100, headOfHousehold: 24150 },
    thresholds: {
      single: [12400, 50400, 105700, 201775, 256225, 640600],
      marriedJoint: [24800, 100800, 211400, 403550, 512450, 768700],
      marriedSeparate: [12400, 50400, 105700, 201775, 256225, 384350],
      headOfHousehold: [17700, 67450, 105700, 201750, 256200, 640600],
    },
  },
  2027: {
    source: 'Rev. Proc. 2026-35, sections 4.01 and 4.15',
    standardDeduction: { single: 16600, marriedJoint: 33200, marriedSeparate: 16600, headOfHousehold: 24925 },
    thresholds: {
      single: [12800, 52025, 109125, 208325, 264550, 661375],
      marriedJoint: [25600, 104050, 218250, 416650, 529100, 793650],
      marriedSeparate: [12800, 52025, 109125, 208325, 264550, 396825],
      headOfHousehold: [18250, 69650, 109100, 208300, 264550, 661350],
    },
  },
};

// Net investment income tax thresholds are set by statute and are not indexed (IRC 1411(b)).
export const NIIT_THRESHOLDS: Record<FilingStatus, number> = {
  single: 200000,
  marriedJoint: 250000,
  marriedSeparate: 125000,
  headOfHousehold: 200000,
};

export type TaxSlice = { rate: number; amount: number; tax: number };

export type ConversionTax = {
  taxYear: number;
  // Year of the table used; differs from taxYear when that year's table is not published yet.
  tableYear: number;
  tableSource: string;
  deduction: number;
  usesStandardDeduction: boolean;
  taxableBefore: number;
  taxableAfter: number;
  // Extra federal income tax caused by the conversion.
  tax: number;
  // The conversion split by the rate each part is taxed at; a 0% part is covered by unused deduction.
  slices: TaxSlice[];
  // Rate on the next dollar before converting, and how much can be converted before the rate rises.
  currentRate: number;
  roomAtCurrentRate: number | null;
  nextRate: number | null;
  niitThreshold: number;
  // Income plus conversion passes the net investment income tax threshold when income alone does not.
  crossesNiitThreshold: boolean;
  aboveNiitThresholdBefore: boolean;
};

function roundCents(value: number): number {
  return Math.round(value * 100) / 100;
}

export function getFederalTaxTable(taxYear: number): { tableYear: number; table: FederalTaxTable } {
  const years = Object.keys(FEDERAL_TAX_TABLES)
    .map(Number)
    .sort((first, second) => first - second);
  const tableYear = years.filter((year) => year <= taxYear).pop() ?? years[0];
  return { tableYear, table: FEDERAL_TAX_TABLES[tableYear] };
}

function bracketEdges(table: FederalTaxTable, filingStatus: FilingStatus): number[] {
  return [0, ...table.thresholds[filingStatus], Infinity];
}

export function calculateFederalIncomeTax(
  taxableIncome: number,
  filingStatus: FilingStatus,
  taxYear: number,
): number {
  const edges = bracketEdges(getFederalTaxTable(taxYear).table, filingStatus);
  const taxable = Math.max(0, taxableIncome);
  const tax = RATES.reduce(
    (sum, rate, index) => sum + rate * Math.max(0, Math.min(taxable, edges[index + 1]) - edges[index]),
    0,
  );
  return roundCents(tax);
}

// Treats all income as ordinary income. Long-term gains and qualified dividends have their own rates,
// so a return with those can owe somewhat more than shown.
export function calculateConversionTax(
  inputs: TaxInputs,
  taxYear: number,
  conversionAmount: number,
): ConversionTax {
  const { tableYear, table } = getFederalTaxTable(taxYear);
  const { filingStatus } = inputs;
  const income = Math.max(0, inputs.incomeByYear[taxYear] ?? 0);
  const amount = Math.max(0, conversionAmount);
  const standard = table.standardDeduction[filingStatus];
  const itemized = inputs.itemizedDeductions ?? 0;
  const deduction = Math.max(standard, itemized);
  const edges = bracketEdges(table, filingStatus);

  // Work on income minus deduction, which is below zero while some deduction is still unused.
  const netBefore = income - deduction;
  const netAfter = netBefore + amount;
  const slices: TaxSlice[] = [];
  if (netBefore < 0 && amount > 0) {
    slices.push({ rate: 0, amount: roundCents(Math.min(amount, -netBefore)), tax: 0 });
  }
  RATES.forEach((rate, index) => {
    const from = Math.max(edges[index], netBefore, 0);
    const to = Math.min(edges[index + 1], netAfter);
    if (to > from) {
      slices.push({ rate, amount: roundCents(to - from), tax: roundCents((to - from) * rate) });
    }
  });

  const taxableBefore = Math.max(0, netBefore);
  const currentIndex = netBefore < 0 ? -1 : RATES.findIndex((_, index) => taxableBefore < edges[index + 1]);
  const currentTop = currentIndex < 0 ? 0 : edges[currentIndex + 1];
  const niitThreshold = NIIT_THRESHOLDS[filingStatus];

  return {
    taxYear,
    tableYear,
    tableSource: table.source,
    deduction,
    usesStandardDeduction: itemized <= standard,
    taxableBefore,
    taxableAfter: Math.max(0, netAfter),
    tax: roundCents(
      calculateFederalIncomeTax(netAfter, filingStatus, taxYear) -
        calculateFederalIncomeTax(netBefore, filingStatus, taxYear),
    ),
    slices,
    currentRate: currentIndex < 0 ? 0 : RATES[currentIndex],
    roomAtCurrentRate: Number.isFinite(currentTop) ? roundCents(currentTop - netBefore) : null,
    nextRate: currentIndex + 1 < RATES.length ? RATES[currentIndex + 1] : null,
    niitThreshold,
    crossesNiitThreshold: income <= niitThreshold && income + amount > niitThreshold,
    aboveNiitThresholdBefore: income > niitThreshold,
  };
}
