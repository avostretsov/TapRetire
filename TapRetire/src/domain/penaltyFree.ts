export type RetirementProfile = {
  personId: string;
  displayName: string;
  dateOfBirth: Date;
};

export type AccessLot = {
  id: string;
  label: string;
  amount: number;
  availableOn: Date;
  source: string;
  employmentPlanId?: string;
  isContingent?: boolean;
  notes?: string;
  iraAccountId?: string;
  taxableConversionPortion?: number;
  isRothIraEarnings?: boolean;
  convertedOn?: Date;
};

export type RothIraAccount = {
  id: string;
  label: string;
  firstTaxYear: number;
};

export type RothIraEarningsExposure = {
  potentialTaxableEarningsAmount: number;
  potentialTaxableEarningsLots: AccessLot[];
  qualifiedClockDate: Date | null;
  isQualifiedClockMet: boolean;
  isQualifiedClockMetBy59_5: boolean;
};

export type CalculationOptions = {
  includeContingent?: boolean;
  age59_5Date?: Date;
};

export type EmploymentPlan = {
  id: string;
  employerName: string;
  providerName?: string;
  planType: '401k' | '403b' | '457';
  status: 'current' | 'terminated';
  allowsRolloverConversionToRoth?: boolean;
  allowsRule55Withdrawals?: boolean;
  allowsRule55OnRolledInFunds?: boolean;
  terminationDate?: Date;
  hasRoth401k?: boolean;
  hasAfterTax401k?: boolean;
};

export type Rule55Assessment = {
  isAgeEligibleNow: boolean;
  qualifyingSeparationFrom: Date;
  terminatedPlans: EmploymentPlan[];
  // Plans left on or after the qualifying date; Rule of 55 can apply to their balances.
  qualifyingTerminatedPlans: EmploymentPlan[];
  currentPlans: EmploymentPlan[];
};

export type DateSnapshot = {
  totalAvailable: number;
  unlockedLots: AccessLot[];
  lockedLots: AccessLot[];
  excludedContingentAmount: number;
};

export type PenaltyFreeSnapshot = {
  asOfDate: Date;
  availableNow: number;
  availableNextYear: number;
  availableAt59_5: number;
  dateAt59_5: Date;
  nextUnlockDate: Date | null;
  nextUnlockAmount: number;
  excludedContingentAmount: number;
};

// Rule of 55: leaving a job any time in the calendar year you turn 55 (or later) qualifies,
// even before the birthday itself.
export function calculateRule55SeparationStartDate(dateOfBirth: Date): Date {
  return new Date(dateOfBirth.getFullYear() + 55, 0, 1);
}

export function qualifiesForRule55(separationDate: Date, dateOfBirth: Date): boolean {
  return separationDate.getTime() >= calculateRule55SeparationStartDate(dateOfBirth).getTime();
}

export function calculate59_5Date(dateOfBirth: Date): Date {
  return new Date(dateOfBirth.getFullYear() + 59, dateOfBirth.getMonth() + 6, dateOfBirth.getDate());
}

export function calculateRothIraMaturityDate(firstTaxYear: number): Date {
  return new Date(firstTaxYear + 5, 0, 1);
}

export function calculateConversionWindowEndDate(convertedOn: Date): Date {
  return new Date(convertedOn.getFullYear() + 5, 0, 1);
}

export function getLockedConversionAmount(lot: AccessLot): number {
  const taxable = lot.taxableConversionPortion;
  if (typeof taxable !== 'number' || !Number.isFinite(taxable)) {
    return lot.amount;
  }
  return Math.max(0, Math.min(lot.amount, taxable));
}

export type ConversionUnlock = {
  unlockOn: Date;
  // The conversion year whose taxed part holds this lot back, if any.
  blockingYear: number | null;
};

// IRS ordering (Pub 590-B): conversions come out oldest calendar year first, and within a year the
// taxed part comes out first. A year with any taxed part therefore holds back that year and every
// later year until its own window ends; earlier years are never affected. From 59.5 the recapture
// penalty no longer applies.
export function calculateConversionUnlocks(
  lots: AccessLot[],
  age59_5Date?: Date,
): Record<string, ConversionUnlock> {
  const taxedYears = new Set(
    lots
      .filter((lot) => lot.convertedOn && getLockedConversionAmount(lot) > 0)
      .map((lot) => (lot.convertedOn as Date).getFullYear()),
  );

  return lots.reduce<Record<string, ConversionUnlock>>((acc, lot) => {
    if (!lot.convertedOn) {
      return acc;
    }
    const year = lot.convertedOn.getFullYear();
    const blockers = [...taxedYears].filter((taxedYear) => taxedYear <= year);
    const blockingYear = blockers.length > 0 ? Math.max(...blockers) : null;
    const windowEnd = blockingYear === null ? null : new Date(blockingYear + 5, 0, 1);

    let unlockOn =
      windowEnd && windowEnd.getTime() > lot.convertedOn.getTime() ? windowEnd : lot.convertedOn;
    let effectiveBlocker = windowEnd && unlockOn === windowEnd ? blockingYear : null;
    if (age59_5Date && unlockOn.getTime() > age59_5Date.getTime()) {
      unlockOn = age59_5Date.getTime() > lot.convertedOn.getTime() ? age59_5Date : lot.convertedOn;
      effectiveBlocker = null;
    }

    acc[lot.id] = { unlockOn, blockingYear: effectiveBlocker };
    return acc;
  }, {});
}

export type EarlyConversionAccess = {
  // Converted money that is held back today by a taxed part still inside its window.
  heldBackAmount: number;
  // Taxed amounts that would come out first, and the 10% penalty on them.
  taxedAmountInWay: number;
  penalty: number;
  // When the held-back money becomes penalty-free without paying anything.
  penaltyFreeOn: Date | null;
};

export function calculateEarlyConversionAccess(
  lots: AccessLot[],
  asOfDate: Date,
  age59_5Date?: Date,
): EarlyConversionAccess {
  const converted = lots.filter(
    (lot) => lot.convertedOn && lot.convertedOn.getTime() <= asOfDate.getTime(),
  );
  const unlocks = calculateConversionUnlocks(converted, age59_5Date);
  const heldBack = converted.filter((lot) => unlocks[lot.id].unlockOn.getTime() > asOfDate.getTime());
  if (heldBack.length === 0) {
    return { heldBackAmount: 0, taxedAmountInWay: 0, penalty: 0, penaltyFreeOn: null };
  }

  const taxedAmountInWay = converted
    .filter((lot) => calculateConversionWindowEndDate(lot.convertedOn as Date).getTime() > asOfDate.getTime())
    .reduce((sum, lot) => sum + getLockedConversionAmount(lot), 0);
  const penaltyFreeOn = heldBack
    .map((lot) => unlocks[lot.id].unlockOn)
    .reduce((latest, date) => (date.getTime() > latest.getTime() ? date : latest));

  return {
    heldBackAmount: heldBack.reduce((sum, lot) => sum + lot.amount, 0),
    taxedAmountInWay,
    penalty: Math.round(taxedAmountInWay * 10) / 100,
    penaltyFreeOn,
  };
}

export function applyConversionOrdering(lots: AccessLot[], age59_5Date?: Date): AccessLot[] {
  const unlocks = calculateConversionUnlocks(lots, age59_5Date);
  return lots.map((lot) => (unlocks[lot.id] ? { ...lot, availableOn: unlocks[lot.id].unlockOn } : lot));
}

// One clock per person: it starts with the first contribution to any Roth IRA.
export function calculateRothIraQualifiedClockDate(rothIraAccounts: RothIraAccount[]): Date | null {
  if (rothIraAccounts.length === 0) {
    return null;
  }
  const earliestTaxYear = Math.min(...rothIraAccounts.map((account) => account.firstTaxYear));
  return calculateRothIraMaturityDate(earliestTaxYear);
}

export function calculatePenaltyFreeForDate(
  lots: AccessLot[],
  asOfDate: Date,
  options: CalculationOptions = {},
): DateSnapshot {
  const includeContingent = options.includeContingent ?? false;
  const consideredLots = applyConversionOrdering(
    includeContingent ? lots : lots.filter((lot) => !lot.isContingent),
    options.age59_5Date,
  );
  const excludedContingentAmount = includeContingent
    ? 0
    : lots
        .filter((lot) => lot.isContingent)
        .reduce((sum, lot) => sum + lot.amount, 0);

  const unlockedLots = consideredLots.filter((lot) => lot.availableOn.getTime() <= asOfDate.getTime());
  const lockedLots = consideredLots.filter((lot) => lot.availableOn.getTime() > asOfDate.getTime());

  return {
    totalAvailable: unlockedLots.reduce((sum, lot) => sum + lot.amount, 0),
    unlockedLots,
    lockedLots,
    excludedContingentAmount,
  };
}

export type ConversionWhatIf = {
  convertedOn: Date;
  amount: number;
  // When the converted money itself becomes penalty-free.
  penaltyFreeOn: Date;
  // Penalty-free on the conversion date, without and with the conversion.
  availableBefore: number;
  availableAfter: number;
  // Conversion money already held back on the conversion date, and the 10% cost to reach it early.
  heldBackAmount: number;
  penaltyBefore: number;
  penaltyAfter: number;
};

export const PLANNED_CONVERSION_LOT_ID = 'planned-conversion';

// A planned conversion of pre-tax money, so all of it is taxed (TECH_SPEC rule 13).
export function calculateConversionWhatIf(
  lots: AccessLot[],
  amount: number,
  convertedOn: Date,
  age59_5Date?: Date,
): ConversionWhatIf {
  const baseline = lots.filter((lot) => !lot.isContingent);
  const planned: AccessLot = {
    id: PLANNED_CONVERSION_LOT_ID,
    label: 'Planned Roth conversion',
    amount,
    convertedOn,
    availableOn: calculateConversionWindowEndDate(convertedOn),
    source: 'Roth conversion',
    taxableConversionPortion: amount,
  };
  const withPlanned = [...baseline, planned];
  const options: CalculationOptions = { includeContingent: false, age59_5Date };

  const convertedBy = (lot: AccessLot) =>
    lot.convertedOn !== undefined && lot.convertedOn.getTime() <= convertedOn.getTime();
  const existingConversions = baseline.filter(convertedBy);
  const unlocks = calculateConversionUnlocks(existingConversions, age59_5Date);
  const heldBack = existingConversions.filter(
    (lot) => unlocks[lot.id].unlockOn.getTime() > convertedOn.getTime(),
  );

  // Years after the latest held-back year come out after it, so their taxed parts are not in the way.
  const lastHeldBackYear = heldBack.reduce(
    (latest, lot) => Math.max(latest, (lot.convertedOn as Date).getFullYear()),
    -Infinity,
  );
  const penaltyToReachHeldBack = (candidates: AccessLot[]) => {
    const taxedInWay = candidates
      .filter(
        (lot) =>
          convertedBy(lot) &&
          (lot.convertedOn as Date).getFullYear() <= lastHeldBackYear &&
          calculateConversionWindowEndDate(lot.convertedOn as Date).getTime() > convertedOn.getTime(),
      )
      .reduce((sum, lot) => sum + getLockedConversionAmount(lot), 0);
    return Math.round(taxedInWay * 10) / 100;
  };

  return {
    convertedOn,
    amount,
    penaltyFreeOn: calculateConversionUnlocks(withPlanned, age59_5Date)[PLANNED_CONVERSION_LOT_ID].unlockOn,
    availableBefore: calculatePenaltyFreeForDate(baseline, convertedOn, options).totalAvailable,
    availableAfter: calculatePenaltyFreeForDate(withPlanned, convertedOn, options).totalAvailable,
    heldBackAmount: heldBack.reduce((sum, lot) => sum + lot.amount, 0),
    penaltyBefore: penaltyToReachHeldBack(baseline),
    penaltyAfter: penaltyToReachHeldBack(withPlanned),
  };
}

export function buildPenaltyFreeSnapshot(
  profile: RetirementProfile,
  lots: AccessLot[],
  asOfDate: Date,
  options: CalculationOptions = {},
): PenaltyFreeSnapshot {
  const dateAt59_5 = calculate59_5Date(profile.dateOfBirth);
  const ordered = { ...options, age59_5Date: options.age59_5Date ?? dateAt59_5 };
  const asOf = calculatePenaltyFreeForDate(lots, asOfDate, ordered);
  const nextYearDate = new Date(asOfDate.getFullYear() + 1, asOfDate.getMonth(), asOfDate.getDate());
  const nextYear = calculatePenaltyFreeForDate(lots, nextYearDate, ordered);
  const at59_5 = calculatePenaltyFreeForDate(lots, dateAt59_5, ordered);

  const lockedLots = asOf.lockedLots.sort(
    (first, second) => first.availableOn.getTime() - second.availableOn.getTime(),
  );

  const nextUnlockDate = lockedLots.length > 0 ? lockedLots[0].availableOn : null;
  const nextUnlockAmount = nextUnlockDate
    ? lockedLots
        .filter((lot) => lot.availableOn.getTime() === nextUnlockDate.getTime())
        .reduce((sum, lot) => sum + lot.amount, 0)
    : 0;

  return {
    asOfDate,
    availableNow: asOf.totalAvailable,
    availableNextYear: nextYear.totalAvailable,
    availableAt59_5: at59_5.totalAvailable,
    dateAt59_5,
    nextUnlockDate,
    nextUnlockAmount,
    excludedContingentAmount: asOf.excludedContingentAmount,
  };
}

export function assessRule55Eligibility(
  profile: RetirementProfile,
  plans: EmploymentPlan[],
  asOfDate: Date,
): Rule55Assessment {
  const qualifyingSeparationFrom = calculateRule55SeparationStartDate(profile.dateOfBirth);
  const terminatedPlans = plans.filter((plan) => plan.status === 'terminated');

  return {
    isAgeEligibleNow: asOfDate.getTime() >= qualifyingSeparationFrom.getTime(),
    qualifyingSeparationFrom,
    terminatedPlans,
    qualifyingTerminatedPlans: terminatedPlans.filter(
      (plan) => plan.terminationDate && qualifiesForRule55(plan.terminationDate, profile.dateOfBirth),
    ),
    currentPlans: plans.filter((plan) => plan.status === 'current'),
  };
}

// Roth IRA age only decides whether earnings are a qualified (tax-free) distribution.
// It never gates penalty-free access to contribution or rollover basis.
export function assessRothIraEarningsExposure(
  profile: RetirementProfile,
  lots: AccessLot[],
  rothIraAccounts: RothIraAccount[],
  asOfDate: Date,
): RothIraEarningsExposure {
  const age59_5Date = calculate59_5Date(profile.dateOfBirth);
  const isAge59_5OrMore = asOfDate.getTime() >= age59_5Date.getTime();
  const qualifiedClockDate = calculateRothIraQualifiedClockDate(rothIraAccounts);
  const isQualifiedClockMet =
    qualifiedClockDate !== null && qualifiedClockDate.getTime() <= asOfDate.getTime();
  const isQualifiedClockMetBy59_5 =
    qualifiedClockDate !== null && qualifiedClockDate.getTime() <= age59_5Date.getTime();

  const potentialTaxableEarningsLots = lots.filter((lot) => {
    if (!lot.isRothIraEarnings) {
      return false;
    }
    if (lot.availableOn.getTime() > asOfDate.getTime()) {
      return false;
    }
    return !isAge59_5OrMore || !isQualifiedClockMet;
  });

  return {
    potentialTaxableEarningsAmount: potentialTaxableEarningsLots.reduce((sum, lot) => sum + lot.amount, 0),
    potentialTaxableEarningsLots,
    qualifiedClockDate,
    isQualifiedClockMet,
    isQualifiedClockMetBy59_5,
  };
}
