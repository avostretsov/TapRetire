import {
  demoEmploymentPlans,
  demoLots,
  demoProfile,
  demoRothIraAccounts,
} from '../domain/demoData';
import {
  assessRothIraEarningsExposure,
  assessRule55Eligibility,
  buildPenaltyFreeSnapshot,
  calculateRothIraMaturityDate,
  calculate59_5Date,
  calculateConversionWindowEndDate,
  calculatePenaltyFreeForDate,
  calculateConversionUnlocks,
  calculateEarlyConversionAccess,
  calculateConversionWhatIf,
  qualifiesForRule55,
} from '../domain/penaltyFree';

describe('penalty-free timeline', () => {
  it('calculates age 59.5 date from date of birth', () => {
    const dateAt59_5 = calculate59_5Date(new Date(1984, 2, 2));
    expect(dateAt59_5.toISOString().slice(0, 10)).toBe('2043-09-02');
  });

  it('calculates Roth IRA maturity date from first tax year', () => {
    const maturityDate = calculateRothIraMaturityDate(2026);
    expect(maturityDate.toISOString().slice(0, 10)).toBe('2031-01-01');
  });

  it('returns available lots for a specific as-of date', () => {
    const asOfDate = new Date(2026, 9, 20);
    const result = calculatePenaltyFreeForDate(demoLots, asOfDate);

    // Contributions, Roth 401k rollover basis and the 2024 backdoor; 2025 and 2026 conversions are
    // held back by their own taxed parts (in-service earnings, the May 2026 pre-tax conversion).
    expect(result.totalAvailable).toBeCloseTo(28000, 2);
    expect(result.unlockedLots).toHaveLength(4);
    expect(result.lockedLots.length).toBeGreaterThan(0);
  });

  it('builds a full snapshot for now, next year and age 59.5', () => {
    const snapshot = buildPenaltyFreeSnapshot(demoProfile, demoLots, new Date(2026, 9, 20));

    expect(snapshot.availableNow).toBeCloseTo(28000, 2);
    expect(snapshot.availableNextYear).toBeCloseTo(28000, 2);
    expect(snapshot.availableAt59_5).toBeCloseTo(127965, 2);
    expect(snapshot.nextUnlockDate?.getTime()).toBe(new Date(2030, 0, 1).getTime());
    expect(snapshot.nextUnlockAmount).toBeCloseTo(10000, 2);
    expect(snapshot.excludedContingentAmount).toBe(0);
  });

  it('includes contingent lots when includeContingent is enabled', () => {
    const lots = [
      ...demoLots,
      {
        id: 'unvested-match',
        label: 'Unvested match',
        amount: 1000,
        availableOn: new Date(2043, 8, 2),
        source: 'Employer match pre-tax',
        isContingent: true,
      },
    ];
    const excluded = buildPenaltyFreeSnapshot(demoProfile, lots, new Date(2045, 0, 1));
    const included = buildPenaltyFreeSnapshot(demoProfile, lots, new Date(2045, 0, 1), {
      includeContingent: true,
    });

    expect(excluded.excludedContingentAmount).toBe(1000);
    expect(included.excludedContingentAmount).toBe(0);
    expect(included.availableNow).toBeCloseTo(128965, 2);
  });

  it('assesses Rule of 55 plan statuses from employment data', () => {
    const assessment = assessRule55Eligibility(
      demoProfile,
      demoEmploymentPlans,
      new Date(2026, 1, 21),
    );

    expect(assessment.isAgeEligibleNow).toBe(false);
    expect(assessment.qualifyingSeparationFrom.getTime()).toBe(new Date(2039, 0, 1).getTime());
    expect(assessment.terminatedPlans.map((plan) => plan.employerName)).toEqual(
      expect.arrayContaining(['Acme Corp', 'Contoso']),
    );
    expect(assessment.currentPlans.map((plan) => plan.employerName)).toEqual(['Fabrikam']);
    expect(assessment.qualifyingTerminatedPlans).toHaveLength(0);
  });

  it('qualifies a separation from Jan 1 of the year of turning 55, not the birthday', () => {
    expect(qualifiesForRule55(new Date(2038, 11, 31), demoProfile.dateOfBirth)).toBe(false);
    expect(qualifiesForRule55(new Date(2039, 0, 2), demoProfile.dateOfBirth)).toBe(true);

    const assessment = assessRule55Eligibility(
      demoProfile,
      [
        {
          id: 'early',
          employerName: 'Early',
          planType: '401k',
          status: 'terminated',
          terminationDate: new Date(2038, 11, 31),
        },
        {
          id: 'qualifying',
          employerName: 'Late',
          planType: '401k',
          status: 'terminated',
          terminationDate: new Date(2039, 0, 2),
        },
      ],
      new Date(2039, 5, 1),
    );
    expect(assessment.isAgeEligibleNow).toBe(true);
    expect(assessment.qualifyingTerminatedPlans.map((plan) => plan.id)).toEqual(['qualifying']);
  });

  it('flags Roth IRA earnings as taxable before qualified-distribution maturity and age 59.5', () => {
    const exposure = assessRothIraEarningsExposure(
      demoProfile,
      [
        {
          id: 'custom-earnings',
          label: 'Custom Roth IRA earnings',
          amount: 1200,
          availableOn: new Date(2025, 0, 1),
          source: 'Roth IRA earnings',
          iraAccountId: 'custom-roth',
          isRothIraEarnings: true,
        },
      ],
      [{ id: 'custom-roth', label: 'Custom Roth IRA', firstTaxYear: 2026 }],
      new Date(2026, 1, 21),
    );

    expect(exposure.potentialTaxableEarningsAmount).toBe(1200);
    expect(exposure.isQualifiedClockMet).toBe(false);
  });

  it('uses one qualified-distribution clock per person from the earliest Roth IRA', () => {
    const exposure = assessRothIraEarningsExposure(
      demoProfile,
      demoLots,
      demoRothIraAccounts,
      new Date(2028, 5, 1),
    );

    expect(exposure.qualifiedClockDate?.toISOString().slice(0, 10)).toBe('2028-01-01');
    expect(exposure.isQualifiedClockMet).toBe(true);
    expect(exposure.isQualifiedClockMetBy59_5).toBe(true);
  });

  it('flags earnings as taxable after 59.5 when the clock ends after the 59.5 date', () => {
    const lateStarter = {
      personId: 'late',
      displayName: 'Late',
      dateOfBirth: new Date(1970, 0, 1),
    };
    const earnings = [
      {
        id: 'late-earnings',
        label: 'Late Roth IRA earnings',
        amount: 900,
        availableOn: new Date(2029, 6, 1),
        source: 'Roth IRA earnings',
        iraAccountId: 'late-roth',
        isRothIraEarnings: true,
      },
    ];
    const accounts = [{ id: 'late-roth', label: 'Late Roth IRA', firstTaxYear: 2027 }];

    const beforeClock = assessRothIraEarningsExposure(
      lateStarter,
      earnings,
      accounts,
      new Date(2031, 0, 1),
    );
    const afterClock = assessRothIraEarningsExposure(
      lateStarter,
      earnings,
      accounts,
      new Date(2032, 0, 1),
    );

    expect(beforeClock.isQualifiedClockMetBy59_5).toBe(false);
    expect(beforeClock.potentialTaxableEarningsAmount).toBe(900);
    expect(afterClock.potentialTaxableEarningsAmount).toBe(0);
  });

  it('makes Roth 401k rollover contributions available from the rollover date', () => {
    const basisLots = demoLots.filter((lot) => lot.source === 'Roth 401k rollover basis');

    expect(calculatePenaltyFreeForDate(basisLots, new Date(2026, 4, 4)).totalAvailable).toBe(0);
    expect(
      calculatePenaltyFreeForDate(basisLots, new Date(2026, 9, 20)).totalAvailable,
    ).toBeCloseTo(15500, 2);
  });

  it('keeps Roth 401k rollover earnings gated to age 59.5', () => {
    const earningsLots = demoLots.filter(
      (lot) => lot.id === 'contoso-roth-401k-rollover-earnings-2026',
    );

    expect(calculatePenaltyFreeForDate(earningsLots, new Date(2043, 8, 1)).totalAvailable).toBe(0);
    expect(
      calculatePenaltyFreeForDate(earningsLots, new Date(2043, 8, 2)).totalAvailable,
    ).toBeCloseTo(1300, 2);
  });

  it('prices early access to conversions held back by a small taxed conversion', () => {
    const access = calculateEarlyConversionAccess(
      demoLots,
      new Date(2026, 9, 20),
      new Date(2043, 8, 2),
    );

    expect(access.heldBackAmount).toBeCloseTo(49115, 2);
    expect(access.taxedAmountInWay).toBeCloseTo(170, 2);
    expect(access.penalty).toBeCloseTo(17, 2);
    expect(access.penaltyFreeOn?.getTime()).toBe(new Date(2031, 0, 1).getTime());
  });

  it('holds the 2025 in-service rollovers until their taxed earnings clear the window', () => {
    const unlocks = calculateConversionUnlocks(demoLots, new Date(2043, 8, 2));

    expect(unlocks['lakeside-in-service-rollover-2025'].unlockOn.getTime()).toBe(
      new Date(2030, 0, 1).getTime(),
    );
    expect(unlocks['lakeside-in-service-rollover-2025'].blockingYear).toBe(2025);
    expect(unlocks['lakeside-in-service-rollover-2026'].blockingYear).toBe(2026);
  });

  it('shows that a conversion this year puts its taxed money ahead of the held-back conversions', () => {
    const whatIf = calculateConversionWhatIf(
      demoLots,
      40000,
      new Date(2026, 10, 7),
      new Date(2043, 8, 2),
    );

    expect(whatIf.penaltyFreeOn.getTime()).toBe(new Date(2031, 0, 1).getTime());
    expect(whatIf.availableBefore).toBeCloseTo(28000, 2);
    expect(whatIf.availableAfter).toBeCloseTo(28000, 2);
    expect(whatIf.heldBackAmount).toBeCloseTo(49115, 2);
    expect(whatIf.penaltyBefore).toBeCloseTo(17, 2);
    expect(whatIf.penaltyAfter).toBeCloseTo(4017, 2);
  });

  it('leaves the early-access cost unchanged for a conversion next year', () => {
    const whatIf = calculateConversionWhatIf(
      demoLots,
      40000,
      new Date(2027, 0, 1),
      new Date(2043, 8, 2),
    );

    expect(whatIf.penaltyFreeOn.getTime()).toBe(new Date(2032, 0, 1).getTime());
    expect(whatIf.availableAfter).toBeCloseTo(whatIf.availableBefore, 2);
    expect(whatIf.heldBackAmount).toBeCloseTo(49115, 2);
    expect(whatIf.penaltyBefore).toBeCloseTo(17, 2);
    expect(whatIf.penaltyAfter).toBeCloseTo(17, 2);
  });

  it('locks a clean conversion year when a taxed conversion joins it', () => {
    const cleanLots = demoLots.filter((lot) => lot.id === 'summit-bd-conversion-2024');
    const whatIf = calculateConversionWhatIf(cleanLots, 1000, new Date(2024, 11, 31));

    expect(whatIf.availableBefore).toBeCloseTo(6500, 2);
    expect(whatIf.availableAfter).toBe(0);
    expect(whatIf.heldBackAmount).toBe(0);
    expect(whatIf.penaltyAfter).toBe(0);
  });

  it('shows no early-access cost when nothing is held back', () => {
    const access = calculateEarlyConversionAccess(
      demoLots.filter(
        (lot) =>
          lot.id !== 'summit-northwind-pretax-conversion-2026' && lot.id !== 'lakeside-in-service-rollover-2025',
      ),
      new Date(2026, 9, 20),
    );

    expect(access.heldBackAmount).toBe(0);
    expect(access.penalty).toBe(0);
  });

  it('makes clean backdoor conversions available from the conversion date', () => {
    const beforeConversion = calculatePenaltyFreeForDate(demoLots, new Date(2024, 11, 29));
    const afterConversion = calculatePenaltyFreeForDate(demoLots, new Date(2024, 11, 30));

    expect(afterConversion.totalAvailable - beforeConversion.totalAvailable).toBeCloseTo(6500, 2);
  });

  const conversion = (id: string, amount: number, convertedOn: Date, taxed?: number) => ({
    id,
    label: id,
    amount,
    convertedOn,
    availableOn: calculateConversionWindowEndDate(convertedOn),
    source: 'Roth conversion',
    ...(taxed === undefined ? {} : { taxableConversionPortion: taxed }),
  });

  it('locks a partly taxed conversion whole until Jan 1 of the conversion year + 5', () => {
    const lots = [conversion('partly-taxed', 7000, new Date(2026, 0, 13), 150)];

    expect(calculatePenaltyFreeForDate(lots, new Date(2030, 11, 31)).totalAvailable).toBe(0);
    expect(calculatePenaltyFreeForDate(lots, new Date(2031, 0, 1)).totalAvailable).toBeCloseTo(
      7000,
      2,
    );
  });

  it('locks the whole conversion when the taxed portion is unknown', () => {
    const lots = [conversion('unknown-taxed', 5000, new Date(2026, 5, 1))];

    expect(calculatePenaltyFreeForDate(lots, new Date(2030, 11, 31)).totalAvailable).toBe(0);
  });

  it('lets a taxed conversion hold back untaxed conversions of the same year and later years only', () => {
    const lots = [
      conversion('backdoor-2024', 7000, new Date(2024, 11, 30), 0),
      conversion('backdoor-2026', 7000, new Date(2026, 0, 13), 0),
      conversion('pre-tax-2026', 11000, new Date(2026, 5, 1), 11000),
      conversion('backdoor-2027', 7000, new Date(2027, 0, 10), 0),
    ];
    const unlocks = calculateConversionUnlocks(lots);

    expect(unlocks['backdoor-2024'].unlockOn.getTime()).toBe(new Date(2024, 11, 30).getTime());
    expect(unlocks['backdoor-2024'].blockingYear).toBeNull();
    expect(unlocks['backdoor-2026'].unlockOn.getTime()).toBe(new Date(2031, 0, 1).getTime());
    expect(unlocks['backdoor-2026'].blockingYear).toBe(2026);
    expect(unlocks['backdoor-2027'].unlockOn.getTime()).toBe(new Date(2031, 0, 1).getTime());

    expect(calculatePenaltyFreeForDate(lots, new Date(2027, 5, 1)).totalAvailable).toBe(7000);
    expect(calculatePenaltyFreeForDate(lots, new Date(2031, 0, 1)).totalAvailable).toBe(32000);
  });

  it('keeps a later taxed conversion from holding back earlier years', () => {
    const lots = [
      conversion('backdoor-2026', 7000, new Date(2026, 0, 13), 0),
      conversion('pre-tax-2027', 11000, new Date(2027, 0, 5), 11000),
    ];

    expect(calculatePenaltyFreeForDate(lots, new Date(2027, 5, 1)).totalAvailable).toBe(7000);
    expect(calculatePenaltyFreeForDate(lots, new Date(2032, 0, 1)).totalAvailable).toBe(18000);
  });

  it('releases every converted lot at the 59.5 date', () => {
    const lots = [conversion('late-pre-tax', 11000, new Date(2042, 0, 5), 11000)];
    const age59_5Date = new Date(2043, 8, 2);

    expect(
      calculatePenaltyFreeForDate(lots, new Date(2043, 8, 1), { age59_5Date }).totalAvailable,
    ).toBe(0);
    expect(calculatePenaltyFreeForDate(lots, age59_5Date, { age59_5Date }).totalAvailable).toBe(
      11000,
    );
  });

  it('does not flag taxable earnings exposure after maturity and age 59.5', () => {
    const exposure = assessRothIraEarningsExposure(
      demoProfile,
      demoLots,
      demoRothIraAccounts,
      new Date(2045, 0, 1),
    );

    expect(exposure.potentialTaxableEarningsAmount).toBe(0);
  });
});
