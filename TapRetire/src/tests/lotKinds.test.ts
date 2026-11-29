import { buildLotFromDraft, findLotKind, realignAgeGatedLots } from '../domain/lotKinds';
import { calculatePenaltyFreeForDate } from '../domain/penaltyFree';

const profile = { personId: 'me', displayName: 'Sam', dateOfBirth: new Date(1990, 0, 1) };

describe('lot kinds', () => {
  it('builds a conversion lot with its 5-year window from the conversion date', () => {
    const kind = findLotKind('Roth conversion', 'Roth IRA');
    const lot = buildLotFromDraft(
      'lot-1',
      { kind: kind!, label: '', amount: 7000, date: new Date(2026, 0, 13), taxableConversionPortion: 0 },
      profile,
      { iraAccountId: 'roth-1' },
    );

    expect(lot.label).toBe('Conversion (incl. backdoor)');
    expect(lot.convertedOn?.getTime()).toBe(new Date(2026, 0, 13).getTime());
    expect(lot.availableOn.getTime()).toBe(new Date(2031, 0, 1).getTime());
    expect(calculatePenaltyFreeForDate([lot], new Date(2026, 0, 14)).totalAvailable).toBe(7000);
  });

  it('dates earnings and pre-tax lots to 59.5 and keeps them aligned when DOB changes', () => {
    const kind = findLotKind('Roth IRA earnings', 'Roth IRA');
    const lot = buildLotFromDraft('lot-2', { kind: kind!, label: 'Growth', amount: 500, date: null }, profile, {});

    expect(lot.isRothIraEarnings).toBe(true);
    expect(lot.availableOn.getTime()).toBe(new Date(2049, 6, 1).getTime());

    const [realigned] = realignAgeGatedLots([lot], profile, { ...profile, dateOfBirth: new Date(1991, 2, 5) });
    expect(realigned.availableOn.getTime()).toBe(new Date(2050, 8, 5).getTime());
  });

  it('finds the Roth IRA rollover-basis kind even though its source mentions Roth 401k', () => {
    expect(findLotKind('Roth 401k rollover basis')?.accountType).toBe('Roth IRA');
  });
});
