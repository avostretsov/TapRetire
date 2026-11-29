import { AccessLot, EmploymentPlan, RothIraAccount } from './penaltyFree';

export type AccountType =
  | 'Roth IRA'
  | 'Traditional IRA'
  | 'Traditional 401k'
  | 'Roth 401k'
  | 'After-tax 401k';

export type TrackedAccount = {
  id: string;
  name: string;
  type: AccountType;
  providerName: string;
  employerName?: string;
  employmentPlanId?: string;
  iraAccountId?: string;
  openedLabel?: string;
};

export type IraAccount = {
  id: string;
  name: string;
  type: 'Roth IRA' | 'Traditional IRA';
  providerName: string;
  firstTaxYear?: number;
};

export function toRothIraAccounts(iraAccounts: IraAccount[]): RothIraAccount[] {
  return iraAccounts
    .filter((account) => account.type === 'Roth IRA' && typeof account.firstTaxYear === 'number')
    .map((account) => ({
      id: account.id,
      label: account.name,
      firstTaxYear: account.firstTaxYear as number,
    }));
}

function hasSourceTypeForPlan(lots: AccessLot[], planId: string, matcher: (source: string) => boolean) {
  return lots.some((lot) => lot.employmentPlanId === planId && matcher(lot.source.toLowerCase()));
}

export function getLotSourceType(source: string): AccountType | null {
  const normalized = source.toLowerCase();
  if (normalized.includes('after-tax')) {
    return 'After-tax 401k';
  }
  if (normalized.includes('roth 401k')) {
    return 'Roth 401k';
  }
  if (normalized.includes('401k') || normalized.includes('pre-tax') || normalized.includes('rollover')) {
    return 'Traditional 401k';
  }
  return null;
}

function normalize(text: string): string {
  return text.trim().toLowerCase();
}

export function buildTrackedAccounts(
  employmentPlans: EmploymentPlan[],
  iraAccounts: IraAccount[],
  lots: AccessLot[],
): TrackedAccount[] {
  const trackedIraAccounts = iraAccounts.map<TrackedAccount>((account) => ({
    id: account.id,
    name: account.name,
    type: account.type,
    providerName: account.providerName,
    iraAccountId: account.id,
    openedLabel:
      typeof account.firstTaxYear === 'number' ? `First tax year: ${account.firstTaxYear}` : undefined,
  }));

  const planAccounts = employmentPlans.flatMap<TrackedAccount>((plan) => {
    const providerName = plan.providerName ?? plan.employerName;
    const employerName = plan.employerName;
    const baseName = `${providerName} • ${employerName}`;

    const supportsRoth =
      plan.hasRoth401k === true ||
      hasSourceTypeForPlan(lots, plan.id, (source) => source.includes('roth 401k'));
    const supportsAfterTax =
      plan.hasAfterTax401k === true ||
      hasSourceTypeForPlan(lots, plan.id, (source) => source.includes('after-tax'));

    const rows: TrackedAccount[] = [
      {
        id: `${plan.id}-traditional`,
        name: `${baseName} Traditional 401k`,
        type: 'Traditional 401k',
        providerName,
        employerName,
        employmentPlanId: plan.id,
      },
    ];

    if (supportsRoth) {
      rows.push({
        id: `${plan.id}-roth`,
        name: `${baseName} Roth 401k`,
        type: 'Roth 401k',
        providerName,
        employerName,
        employmentPlanId: plan.id,
      });
    }

    if (supportsAfterTax) {
      rows.push({
        id: `${plan.id}-after-tax`,
        name: `${baseName} After-tax 401k`,
        type: 'After-tax 401k',
        providerName,
        employerName,
        employmentPlanId: plan.id,
      });
    }

    return rows;
  });

  return [...trackedIraAccounts, ...planAccounts];
}

export function resolveLotAccountId(
  lot: AccessLot,
  trackedAccounts: TrackedAccount[],
  employmentPlans: EmploymentPlan[],
): string | null {
  const sourceType = getLotSourceType(lot.source);
  const labelLower = lot.label.toLowerCase();
  const providerByPlanId = employmentPlans.reduce<Record<string, string>>((acc, plan) => {
    acc[plan.id] = normalize(plan.providerName ?? plan.employerName);
    return acc;
  }, {});

  if (lot.employmentPlanId && sourceType) {
    const directMatch = trackedAccounts.find(
      (account) =>
        account.employmentPlanId === lot.employmentPlanId &&
        account.type === sourceType,
    );
    if (directMatch) {
      return directMatch.id;
    }
  }

  if (lot.iraAccountId) {
    const rothAccountMatch = trackedAccounts.find(
      (account) => account.iraAccountId === lot.iraAccountId,
    );
    if (rothAccountMatch) {
      return rothAccountMatch.id;
    }
  }

  if (lot.employmentPlanId && sourceType) {
    const providerName = providerByPlanId[lot.employmentPlanId];
    const byProvider = trackedAccounts.find(
      (account) =>
        account.type === sourceType &&
        normalize(account.providerName) === providerName,
    );
    if (byProvider) {
      return byProvider.id;
    }
  }

  const rothIraByLabel = trackedAccounts.find(
    (account) =>
      account.type === 'Roth IRA' &&
      labelLower.includes(normalize(account.providerName)) &&
      labelLower.includes('roth ira'),
  );
  if (rothIraByLabel) {
    return rothIraByLabel.id;
  }

  if (sourceType) {
    const byProviderInLabel = trackedAccounts.find(
      (account) =>
        account.type === sourceType &&
        labelLower.includes(normalize(account.providerName)),
    );
    if (byProviderInLabel) {
      return byProviderInLabel.id;
    }
  }

  return null;
}
