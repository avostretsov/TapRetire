import { sampleCsv } from '../domain/sampleCsv';
import { importLotsFromCsv } from '../domain/csvImport';
import { demoProfile } from '../domain/demoData';

describe('importLotsFromCsv', () => {
  it('parses supported rows into access lots', () => {
    const result = importLotsFromCsv(sampleCsv, demoProfile);

    expect(result.parsedRows).toBe(10);
    expect(result.lots.length).toBeGreaterThanOrEqual(8);
    expect(result.rowMappings.length).toBe(result.parsedRows);
    expect(result.skippedRows).toBe(
      result.rowMappings.filter((mapping) => mapping.status !== 'mapped').length,
    );
  });

  it('maps backdoor conversion rows with conversion date and 5-year window', () => {
    const result = importLotsFromCsv(sampleCsv, demoProfile);
    const conversions = result.lots.filter((lot) => lot.source === 'Roth conversion');

    expect(conversions.length).toBeGreaterThanOrEqual(2);
    expect(conversions[0].availableOn.getFullYear()).toBeGreaterThanOrEqual(2029);
    expect(conversions.every((lot) => lot.convertedOn instanceof Date)).toBe(true);
  });

  it('maps 401k rows to age 59.5 access date by default', () => {
    const result = importLotsFromCsv(sampleCsv, demoProfile);
    const preTaxLot = result.lots.find((lot) => lot.label.includes('Bluepeak: Pre-tax 401K'));

    expect(preTaxLot).toBeDefined();
    expect(preTaxLot?.availableOn.toISOString().slice(0, 10)).toBe('2043-09-02');
    expect(preTaxLot?.employmentPlanId).toBe('bluepeak-401k');
  });

  it('maps Roth 401k contributions to the transaction date, not a 5-year date', () => {
    const csv = [
      sampleCsv.split('\n')[0],
      '3/14/25,2025,Bluepeak: Roth 401K,Contribution,,,500,,,,',
    ].join('\n');
    const result = importLotsFromCsv(csv, demoProfile);
    const rothLot = result.lots.find((lot) => lot.source === 'Roth 401k contribution');

    expect(rothLot).toBeDefined();
    expect(rothLot?.availableOn.toISOString().slice(0, 10)).toBe('2025-03-14');
    expect(rothLot?.employmentPlanId).toBe('bluepeak-401k');
  });

  it('generates row-level mapping reasons for auditability', () => {
    const result = importLotsFromCsv(sampleCsv, demoProfile);
    const mappedRow = result.rowMappings.find((mapping) => mapping.status === 'mapped');

    expect(mappedRow).toBeDefined();
    expect(mappedRow?.reason.length).toBeGreaterThan(5);
  });
});
