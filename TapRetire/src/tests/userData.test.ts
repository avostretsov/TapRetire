import { buildTrackedAccounts, resolveLotAccountId } from '../domain/accounts';
import { calculatePenaltyFreeForDate } from '../domain/penaltyFree';
import {
  createDemoUserData,
  createEmptyUserData,
  deserializeUserData,
  removeEmploymentPlan,
  removeIraAccount,
  serializeUserData,
} from '../domain/userData';

describe('user data persistence', () => {
  it('round-trips demo data without changing dates or calculations', () => {
    const demo = createDemoUserData();
    const restored = deserializeUserData(serializeUserData(demo));

    expect(restored).not.toBeNull();
    expect(restored?.isDemo).toBe(true);
    expect(restored?.profile.dateOfBirth.getTime()).toBe(demo.profile.dateOfBirth.getTime());
    expect(restored?.lots).toHaveLength(demo.lots.length);

    const asOf = new Date(2026, 1, 21);
    expect(calculatePenaltyFreeForDate(restored?.lots ?? [], asOf).totalAvailable).toBeCloseTo(
      calculatePenaltyFreeForDate(demo.lots, asOf).totalAvailable,
      2,
    );
    const summit2026 = restored?.lots.find((lot) => lot.id === 'summit-bd-conversion-2025');
    expect(summit2026?.convertedOn?.getDate()).toBe(13);
    expect(restored?.taxInputs).toEqual(demo.taxInputs);
  });

  it('drops tax inputs with an unknown filing status', () => {
    const raw = JSON.parse(serializeUserData(createDemoUserData()));
    raw.taxInputs.filingStatus = 'other';

    expect(deserializeUserData(JSON.stringify(raw))?.taxInputs).toBeUndefined();
  });

  it('rejects malformed or unknown-version payloads', () => {
    expect(deserializeUserData('not json')).toBeNull();
    expect(deserializeUserData(JSON.stringify({ version: 2 }))).toBeNull();

    const broken = JSON.parse(serializeUserData(createDemoUserData()));
    broken.lots[0].availableOn = '2026-02-30';
    expect(deserializeUserData(JSON.stringify(broken))).toBeNull();
  });

  it('starts empty user data with only a profile', () => {
    const data = createEmptyUserData({ personId: 'me', displayName: 'Sam', dateOfBirth: new Date(1990, 0, 1) });

    expect(data.isDemo).toBe(false);
    expect(data.lots).toHaveLength(0);
    expect(deserializeUserData(serializeUserData(data))?.profile.displayName).toBe('Sam');
  });

  it('removes an account together with its lots', () => {
    const demo = createDemoUserData();
    const withoutSummit = removeIraAccount(demo, 'summit-roth-ira');
    const withoutContosoPlan = removeEmploymentPlan(demo, 'contoso-401k');

    expect(withoutSummit.lots.some((lot) => lot.iraAccountId === 'summit-roth-ira')).toBe(false);
    expect(withoutContosoPlan.lots.some((lot) => lot.employmentPlanId === 'contoso-401k')).toBe(false);
  });

  it('links every demo lot to a tracked account without relying on labels', () => {
    const demo = createDemoUserData();
    const tracked = buildTrackedAccounts(demo.employmentPlans, demo.iraAccounts, demo.lots);
    const unresolved = demo.lots.filter(
      (lot) => resolveLotAccountId(lot, tracked, demo.employmentPlans) === null,
    );

    expect(unresolved.map((lot) => lot.id)).toEqual([]);
  });

  it('shows Roth and after-tax sub-accounts for plans flagged before any lots exist', () => {
    const tracked = buildTrackedAccounts(
      [
        {
          id: 'new-plan',
          employerName: 'Acme',
          planType: '401k',
          status: 'current',
          hasRoth401k: true,
          hasAfterTax401k: true,
        },
      ],
      [],
      [],
    );

    expect(tracked.map((account) => account.type)).toEqual([
      'Traditional 401k',
      'Roth 401k',
      'After-tax 401k',
    ]);
  });
});
