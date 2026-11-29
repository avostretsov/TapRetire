import { evaluateProRataAlert } from '../domain/proRataAlert';

describe('evaluateProRataAlert', () => {
  it('does not trigger when pre-tax Traditional IRA balance is zero', () => {
    const alert = evaluateProRataAlert(
      {
        traditionalIraPretaxBalance: 0,
      },
      new Date(2026, 1, 21),
    );

    expect(alert.isTriggered).toBe(false);
  });

  it('triggers with high urgency in Q4 when pre-tax Traditional IRA balance is present', () => {
    const alert = evaluateProRataAlert(
      {
        traditionalIraPretaxBalance: 15000,
      },
      new Date(2026, 10, 1),
    );

    expect(alert.isTriggered).toBe(true);
    expect(alert.isHighUrgency).toBe(true);
    expect(alert.title).toContain('pro-rata');
  });

  it('triggers with non-zero pre-tax Traditional IRA balance even without backdoor intent', () => {
    const alert = evaluateProRataAlert(
      {
        traditionalIraPretaxBalance: 22000,
      },
      new Date(2026, 6, 1),
    );

    expect(alert.isTriggered).toBe(true);
  });
});
