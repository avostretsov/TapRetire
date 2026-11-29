import { IraAccount } from './accounts';
import {
  demoDataGaps,
  demoEmploymentPlans,
  demoIraAccounts,
  demoLots,
  demoProfile,
  demoProRataInput,
  demoTaxInputs,
} from './demoData';
import { FILING_STATUS_LABELS, FilingStatus, TaxInputs } from './federalTax';
import { formatIsoDate, parseIsoDate } from './formatting';
import { AccessLot, EmploymentPlan, RetirementProfile } from './penaltyFree';
import { ProRataInput } from './proRataAlert';

export const USER_DATA_KEY = 'tapretire.user-data.v1';

export type UserData = {
  version: 1;
  isDemo: boolean;
  profile: RetirementProfile;
  iraAccounts: IraAccount[];
  employmentPlans: EmploymentPlan[];
  lots: AccessLot[];
  proRataInput: ProRataInput;
  // Unset until the user enters them on the conversion card.
  taxInputs?: TaxInputs;
  dataGaps: string[];
};

export function createEmptyUserData(profile: RetirementProfile): UserData {
  return {
    version: 1,
    isDemo: false,
    profile,
    iraAccounts: [],
    employmentPlans: [],
    lots: [],
    proRataInput: { traditionalIraPretaxBalance: 0 },
    dataGaps: [],
  };
}

export function createDemoUserData(): UserData {
  return {
    version: 1,
    isDemo: true,
    profile: { ...demoProfile },
    iraAccounts: demoIraAccounts.map((account) => ({ ...account })),
    employmentPlans: demoEmploymentPlans.map((plan) => ({ ...plan })),
    lots: demoLots.map((lot) => ({ ...lot })),
    proRataInput: { ...demoProRataInput },
    taxInputs: { ...demoTaxInputs, incomeByYear: { ...demoTaxInputs.incomeByYear } },
    dataGaps: [...demoDataGaps],
  };
}

export function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

const LOT_DATE_FIELDS = ['availableOn', 'convertedOn'] as const;

export function serializeUserData(data: UserData): string {
  return JSON.stringify({
    ...data,
    profile: { ...data.profile, dateOfBirth: formatIsoDate(data.profile.dateOfBirth) },
    employmentPlans: data.employmentPlans.map((plan) => ({
      ...plan,
      terminationDate: plan.terminationDate ? formatIsoDate(plan.terminationDate) : undefined,
    })),
    lots: data.lots.map((lot) => {
      const encoded: Record<string, unknown> = { ...lot };
      LOT_DATE_FIELDS.forEach((field) => {
        const value = lot[field];
        encoded[field] = value ? formatIsoDate(value) : undefined;
      });
      return encoded;
    }),
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readDate(value: unknown): Date | null {
  return typeof value === 'string' ? parseIsoDate(value) : null;
}

function readLot(value: unknown): AccessLot | null {
  if (!isRecord(value)) {
    return null;
  }
  const availableOn = readDate(value.availableOn);
  if (
    typeof value.id !== 'string' ||
    typeof value.label !== 'string' ||
    typeof value.source !== 'string' ||
    typeof value.amount !== 'number' ||
    !Number.isFinite(value.amount) ||
    !availableOn
  ) {
    return null;
  }
  const convertedOn = value.convertedOn === undefined ? undefined : readDate(value.convertedOn);
  if (convertedOn === null) {
    return null;
  }
  return { ...(value as AccessLot), availableOn, ...(convertedOn ? { convertedOn } : {}) };
}

function readPlan(value: unknown): EmploymentPlan | null {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.employerName !== 'string' ||
    (value.status !== 'current' && value.status !== 'terminated')
  ) {
    return null;
  }
  const terminationDate =
    value.terminationDate === undefined ? undefined : readDate(value.terminationDate);
  if (terminationDate === null) {
    return null;
  }
  return { ...(value as EmploymentPlan), terminationDate };
}

function readIraAccount(value: unknown): IraAccount | null {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.name !== 'string' ||
    typeof value.providerName !== 'string' ||
    (value.type !== 'Roth IRA' && value.type !== 'Traditional IRA')
  ) {
    return null;
  }
  return value as IraAccount;
}

function readList<T>(value: unknown, reader: (item: unknown) => T | null): T[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const items = value.map(reader);
  return items.every((item): item is T => item !== null) ? items : null;
}

// Returns null for anything that is not a complete, valid v1 payload.
export function deserializeUserData(raw: string): UserData | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || parsed.version !== 1 || !isRecord(parsed.profile)) {
    return null;
  }

  const dateOfBirth = readDate(parsed.profile.dateOfBirth);
  const iraAccounts = readList(parsed.iraAccounts, readIraAccount);
  const employmentPlans = readList(parsed.employmentPlans, readPlan);
  const lots = readList(parsed.lots, readLot);
  const proRata = isRecord(parsed.proRataInput) ? parsed.proRataInput.traditionalIraPretaxBalance : 0;
  if (!dateOfBirth || !iraAccounts || !employmentPlans || !lots) {
    return null;
  }

  return {
    version: 1,
    isDemo: parsed.isDemo === true,
    profile: {
      personId: typeof parsed.profile.personId === 'string' ? parsed.profile.personId : 'me',
      displayName: typeof parsed.profile.displayName === 'string' ? parsed.profile.displayName : '',
      dateOfBirth,
    },
    iraAccounts,
    employmentPlans,
    lots,
    proRataInput: {
      traditionalIraPretaxBalance: typeof proRata === 'number' && proRata > 0 ? proRata : 0,
    },
    taxInputs: readTaxInputs(parsed.taxInputs),
    dataGaps: Array.isArray(parsed.dataGaps)
      ? parsed.dataGaps.filter((gap): gap is string => typeof gap === 'string')
      : [],
  };
}

function readTaxInputs(value: unknown): TaxInputs | undefined {
  if (!isRecord(value) || typeof value.filingStatus !== 'string' || !(value.filingStatus in FILING_STATUS_LABELS)) {
    return undefined;
  }
  const incomeByYear: Record<number, number> = {};
  if (isRecord(value.incomeByYear)) {
    Object.entries(value.incomeByYear).forEach(([year, income]) => {
      if (/^\d{4}$/.test(year) && typeof income === 'number' && Number.isFinite(income) && income >= 0) {
        incomeByYear[Number(year)] = income;
      }
    });
  }
  const itemized = value.itemizedDeductions;
  return {
    filingStatus: value.filingStatus as FilingStatus,
    incomeByYear,
    itemizedDeductions: typeof itemized === 'number' && itemized > 0 ? itemized : undefined,
  };
}

// Removes an account and every lot linked to it.
export function removeIraAccount(data: UserData, accountId: string): UserData {
  return {
    ...data,
    iraAccounts: data.iraAccounts.filter((account) => account.id !== accountId),
    lots: data.lots.filter((lot) => lot.iraAccountId !== accountId),
  };
}

export function removeEmploymentPlan(data: UserData, planId: string): UserData {
  return {
    ...data,
    employmentPlans: data.employmentPlans.filter((plan) => plan.id !== planId),
    lots: data.lots.filter((lot) => lot.employmentPlanId !== planId),
  };
}
