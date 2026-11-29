import {
  calculateConversionTax,
  calculateFederalIncomeTax,
  getFederalTaxTable,
  TaxInputs,
} from '../domain/federalTax';

describe('federal income tax tables', () => {
  // The IRS tables print the tax owed at each bracket start; these match Rev. Proc. 2025-32 and 2026-35.
  it('matches the cumulative amounts printed in the IRS tables', () => {
    expect(calculateFederalIncomeTax(211400, 'marriedJoint', 2026)).toBe(35932);
    expect(calculateFederalIncomeTax(768700, 'marriedJoint', 2026)).toBe(206583.5);
    expect(calculateFederalIncomeTax(640600, 'single', 2026)).toBe(192979.25);
    expect(calculateFederalIncomeTax(640600, 'headOfHousehold', 2026)).toBe(191171);
    expect(calculateFederalIncomeTax(384350, 'marriedSeparate', 2026)).toBe(103291.75);
    expect(calculateFederalIncomeTax(793650, 'marriedJoint', 2027)).toBe(213290.5);
    expect(calculateFederalIncomeTax(661375, 'single', 2027)).toBe(199237.75);
    expect(calculateFederalIncomeTax(661350, 'headOfHousehold', 2027)).toBe(197360);
  });

  it('uses the latest published table for later years', () => {
    expect(getFederalTaxTable(2030).tableYear).toBe(2027);
    expect(getFederalTaxTable(2026).tableYear).toBe(2026);
  });
});

describe('tax on a Roth conversion', () => {
  const inputs: TaxInputs = {
    filingStatus: 'marriedJoint',
    incomeByYear: { 2026: 200000, 2027: 170000 },
  };

  it('splits a conversion that crosses from 22% into 24%', () => {
    const result = calculateConversionTax(inputs, 2026, 55000);

    expect(result.taxableBefore).toBe(167800);
    expect(result.currentRate).toBe(0.22);
    expect(result.roomAtCurrentRate).toBe(43600);
    expect(result.slices).toEqual([
      { rate: 0.22, amount: 43600, tax: 9592 },
      { rate: 0.24, amount: 11400, tax: 2736 },
    ]);
    expect(result.tax).toBe(12328);
    expect(result.crossesNiitThreshold).toBe(true);
  });

  it('keeps a conversion sized to the bracket room at one rate', () => {
    const result = calculateConversionTax(inputs, 2026, 43600);

    expect(result.slices).toEqual([{ rate: 0.22, amount: 43600, tax: 9592 }]);
    expect(result.tax).toBe(9592);
    expect(result.crossesNiitThreshold).toBe(false);
  });

  it('taxes the whole conversion at 22% in the lower-income year', () => {
    const result = calculateConversionTax(inputs, 2027, 55000);

    expect(result.deduction).toBe(33200);
    expect(result.taxableBefore).toBe(136800);
    expect(result.roomAtCurrentRate).toBe(81450);
    expect(result.tax).toBe(12100);
    expect(result.crossesNiitThreshold).toBe(false);
  });

  it('lets unused deduction absorb the first part of a conversion', () => {
    const result = calculateConversionTax({ filingStatus: 'single', incomeByYear: { 2026: 10000 } }, 2026, 20000);

    expect(result.slices).toEqual([
      { rate: 0, amount: 6100, tax: 0 },
      { rate: 0.1, amount: 12400, tax: 1240 },
      { rate: 0.12, amount: 1500, tax: 180 },
    ]);
    expect(result.tax).toBe(1420);
    expect(result.currentRate).toBe(0);
    expect(result.roomAtCurrentRate).toBe(6100);
  });

  it('uses itemized deductions only when they beat the standard deduction', () => {
    const itemized = calculateConversionTax({ ...inputs, itemizedDeductions: 40000 }, 2026, 1000);
    const smaller = calculateConversionTax({ ...inputs, itemizedDeductions: 20000 }, 2026, 1000);

    expect(itemized.deduction).toBe(40000);
    expect(itemized.usesStandardDeduction).toBe(false);
    expect(smaller.deduction).toBe(32200);
    expect(smaller.usesStandardDeduction).toBe(true);
  });
});
