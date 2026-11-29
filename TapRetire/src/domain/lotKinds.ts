import { AccountType, getLotSourceType } from './accounts';
import {
  AccessLot,
  calculate59_5Date,
  calculateConversionWindowEndDate,
  RetirementProfile,
} from './penaltyFree';

// How a lot's penalty-free date is set when entered by the user:
// - entered: the date the money went in (contributions, rollover basis)
// - converted: the conversion date; the 5-year window end is derived
// - age59_5: always the profile's 59½ date
export type LotDateMode = 'entered' | 'converted' | 'age59_5';

export type LotKind = {
  source: string;
  label: string;
  accountType: AccountType;
  dateMode: LotDateMode;
  isRothIraEarnings?: boolean;
};

export const LOT_KINDS: LotKind[] = [
  { source: 'Roth IRA contribution', label: 'Contribution', accountType: 'Roth IRA', dateMode: 'entered' },
  { source: 'Roth conversion', label: 'Conversion (incl. backdoor)', accountType: 'Roth IRA', dateMode: 'converted' },
  {
    source: 'Mega backdoor rollover',
    label: 'After-tax 401k rollover (mega backdoor)',
    accountType: 'Roth IRA',
    dateMode: 'converted',
  },
  {
    source: 'Roth 401k rollover basis',
    label: 'Roth 401k rollover basis',
    accountType: 'Roth IRA',
    dateMode: 'entered',
  },
  {
    source: 'Roth IRA earnings',
    label: 'Earnings',
    accountType: 'Roth IRA',
    dateMode: 'age59_5',
    isRothIraEarnings: true,
  },
  { source: 'Traditional IRA pre-tax', label: 'Pre-tax balance', accountType: 'Traditional IRA', dateMode: 'age59_5' },
  {
    source: 'Traditional IRA basis',
    label: 'Nondeductible basis',
    accountType: 'Traditional IRA',
    dateMode: 'age59_5',
  },
  { source: 'Pre-tax 401k contribution', label: 'Contributions', accountType: 'Traditional 401k', dateMode: 'age59_5' },
  { source: 'Pre-tax 401k earnings', label: 'Earnings', accountType: 'Traditional 401k', dateMode: 'age59_5' },
  { source: 'Pre-tax 401k', label: 'Rolled-in pre-tax', accountType: 'Traditional 401k', dateMode: 'age59_5' },
  { source: 'Employer match pre-tax', label: 'Employer match', accountType: 'Traditional 401k', dateMode: 'age59_5' },
  { source: 'Roth 401k contribution', label: 'Contributions', accountType: 'Roth 401k', dateMode: 'entered' },
  { source: 'Roth 401k earnings', label: 'Earnings', accountType: 'Roth 401k', dateMode: 'age59_5' },
  { source: 'After-tax 401k', label: 'After-tax contributions', accountType: 'After-tax 401k', dateMode: 'age59_5' },
];

export function getLotKindsForAccountType(accountType: AccountType): LotKind[] {
  return LOT_KINDS.filter((kind) => kind.accountType === accountType);
}

export function findLotKind(source: string, accountType?: AccountType): LotKind | undefined {
  const type = accountType ?? getLotSourceType(source) ?? undefined;
  return (
    LOT_KINDS.find((kind) => kind.source === source && kind.accountType === type) ??
    LOT_KINDS.find((kind) => kind.source === source)
  );
}

export type LotDraft = {
  kind: LotKind;
  label: string;
  amount: number;
  date: Date | null;
  taxableConversionPortion?: number;
  isContingent?: boolean;
  notes?: string;
};

export function buildLotFromDraft(
  id: string,
  draft: LotDraft,
  profile: RetirementProfile,
  link: { iraAccountId?: string; employmentPlanId?: string },
): AccessLot {
  const { kind } = draft;
  const lot: AccessLot = {
    id,
    label: draft.label.trim() || kind.label,
    amount: Math.max(0, draft.amount),
    source: kind.source,
    availableOn: calculate59_5Date(profile.dateOfBirth),
    ...link,
  };

  if (kind.dateMode === 'entered' && draft.date) {
    lot.availableOn = draft.date;
  }
  if (kind.dateMode === 'converted' && draft.date) {
    lot.convertedOn = draft.date;
    lot.availableOn = calculateConversionWindowEndDate(draft.date);
  }
  if (kind.dateMode === 'converted' && typeof draft.taxableConversionPortion === 'number') {
    lot.taxableConversionPortion = Math.max(0, Math.min(lot.amount, draft.taxableConversionPortion));
  }
  if (kind.isRothIraEarnings) {
    lot.isRothIraEarnings = true;
  }
  if (draft.isContingent) {
    lot.isContingent = true;
  }
  if (draft.notes?.trim()) {
    lot.notes = draft.notes.trim();
  }
  return lot;
}

// Keeps lots whose date is the 59½ date in step with a changed date of birth.
export function realignAgeGatedLots(
  lots: AccessLot[],
  previous: RetirementProfile,
  next: RetirementProfile,
): AccessLot[] {
  const previous59_5 = calculate59_5Date(previous.dateOfBirth).getTime();
  const next59_5 = calculate59_5Date(next.dateOfBirth);
  return lots.map((lot) =>
    lot.availableOn.getTime() === previous59_5 && !lot.convertedOn
      ? { ...lot, availableOn: next59_5 }
      : lot,
  );
}
