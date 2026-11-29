import { AccessLot, calculate59_5Date, RetirementProfile } from './penaltyFree';

type RawCsvRow = Record<string, string>;

export type CsvImportResult = {
  lots: AccessLot[];
  warnings: string[];
  parsedRows: number;
  skippedRows: number;
  rowMappings: CsvRowMapping[];
};

export type CsvRowMapping = {
  rowNumber: number;
  account: string;
  transactionType: string;
  amount: number;
  status: 'mapped' | 'skipped' | 'warning';
  reason: string;
  lotId?: string;
};

function parseCsvLine(line: string): string[] {
  const values: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];

    if (char === '"') {
      if (inQuotes && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      values.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }

  values.push(current.trim());
  return values;
}

function parseCsv(text: string): RawCsvRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length < 2) {
    return [];
  }

  const headers = parseCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const values = parseCsvLine(line);
    return headers.reduce<RawCsvRow>((acc, header, index) => {
      acc[header] = values[index] ?? '';
      return acc;
    }, {});
  });
}

function parseMoney(value: string): number {
  const normalized = value.replace(/[$,\s]/g, '');
  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseOptionalMoney(value: string): number | null {
  const cleaned = value.trim();
  if (!cleaned) {
    return null;
  }
  return parseMoney(cleaned);
}

function parseDateMaybe(value: string): Date | null {
  const cleaned = value.trim();
  if (!cleaned) {
    return null;
  }

  const date = new Date(cleaned);
  if (!Number.isNaN(date.getTime())) {
    return date;
  }

  const match = cleaned.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2})$/);
  if (!match) {
    return null;
  }

  const month = Number.parseInt(match[1], 10) - 1;
  const day = Number.parseInt(match[2], 10);
  const year = 2000 + Number.parseInt(match[3], 10);
  return new Date(year, month, day);
}

function parseAvailabilityDate(value: string): Date | null {
  const cleaned = value.trim();
  if (!cleaned) {
    return null;
  }

  if (normalize(cleaned).includes('anytime')) {
    return null;
  }

  return parseDateMaybe(cleaned);
}

function normalize(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

function buildFiveYearDate(referenceDate: Date): Date {
  return new Date(referenceDate.getFullYear() + 5, 0, 1);
}

// "Bluepeak: Pre-tax 401K" belongs to the plan "bluepeak-401k": the provider before the colon names the plan.
function inferEmploymentPlanId(normalizedAccount: string): string | undefined {
  if (!normalizedAccount.includes('401k')) {
    return undefined;
  }
  const provider = normalizedAccount.split(':')[0].trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return provider ? `${provider}-401k` : undefined;
}

export function importLotsFromCsv(csvText: string, profile: RetirementProfile): CsvImportResult {
  const rows = parseCsv(csvText);
  const warnings: string[] = [];
  const lots: AccessLot[] = [];
  const rowMappings: CsvRowMapping[] = [];

  rows.forEach((row, rowIndex) => {
    const rowNumber = rowIndex + 2;
    const account = row['Account '] ?? row['Account'] ?? '';
    const transactionType = row['Transaction type'] ?? '';
    const backDoor = row['Back door Roth'] ?? '';
    const megaBackDoor = row['Mega back door'] ?? '';
    const comments = row['Comments'] ?? '';
    const canWithdraw = row['Can withdraw'] ?? '';
    const amount = parseMoney(row['Amount '] ?? row['Amount'] ?? '');
    const taxableConversionPortion = parseOptionalMoney(
      row['Taxable conversion portion'] ??
        row['Taxable conversion amount'] ??
        row['Taxable amount'] ??
        '',
    );

    if (!account || !transactionType) {
      rowMappings.push({
        rowNumber,
        account,
        transactionType,
        amount,
        status: 'skipped',
        reason: 'Missing account or transaction type',
      });
      return;
    }

    if (amount <= 0) {
      rowMappings.push({
        rowNumber,
        account,
        transactionType,
        amount,
        status: 'skipped',
        reason: 'Missing or zero amount',
      });
      return;
    }

    const normalizedAccount = normalize(account);
    const normalizedType = normalize(transactionType);
    const normalizedBackDoor = normalize(backDoor);
    const normalizedMega = normalize(megaBackDoor);
    const employmentPlanId = inferEmploymentPlanId(normalizedAccount);
    const transactionDate =
      parseDateMaybe(row['Transaction date'] ?? '') ??
      parseAvailabilityDate(canWithdraw) ??
      parseDateMaybe(comments) ??
      new Date();

    const lotBase = {
      id: `csv-${rowIndex + 1}`,
      label: `${account.trim()} ${transactionType.trim()}`,
      amount,
      source: transactionType.trim(),
    };

    if (normalizedAccount.includes('roth ira') && normalizedType.includes('contribution')) {
      const lot = {
        ...lotBase,
        availableOn: transactionDate,
      };
      lots.push(lot);
      rowMappings.push({
        rowNumber,
        account,
        transactionType,
        amount,
        status: 'mapped',
        reason: 'Roth IRA contribution mapped as immediately available basis',
        lotId: lot.id,
      });
      return;
    }

    if (
      normalizedAccount.includes('roth ira') &&
      normalizedType.includes('conversion') &&
      normalizedBackDoor.includes('step 2')
    ) {
      const lot = {
        ...lotBase,
        source: 'Roth conversion',
        convertedOn: transactionDate,
        availableOn: buildFiveYearDate(transactionDate),
        ...(taxableConversionPortion !== null ? { taxableConversionPortion } : {}),
      };
      lots.push(lot);
      rowMappings.push({
        rowNumber,
        account,
        transactionType,
        amount,
        status: 'mapped',
        reason: 'Backdoor conversion mapped with its conversion date and 5-year window',
        lotId: lot.id,
      });
      return;
    }

    if (
      normalizedAccount.includes('roth ira') &&
      (normalizedType.includes('roll over') || normalizedType.includes('in service withdrawal')) &&
      normalizedMega.includes('step 2')
    ) {
      const lot = {
        ...lotBase,
        source: 'Mega backdoor rollover',
        convertedOn: transactionDate,
        availableOn: buildFiveYearDate(transactionDate),
        ...(taxableConversionPortion !== null ? { taxableConversionPortion } : {}),
      };
      lots.push(lot);
      rowMappings.push({
        rowNumber,
        account,
        transactionType,
        amount,
        status: 'mapped',
        reason: 'Mega backdoor rollover mapped as a conversion with its 5-year window',
        lotId: lot.id,
      });
      return;
    }

    if (normalizedAccount.includes('roth 401k') && normalizedType.includes('contribution')) {
      const lot = {
        ...lotBase,
        source: 'Roth 401k contribution',
        availableOn: transactionDate,
        employmentPlanId,
      };
      lots.push(lot);
      rowMappings.push({
        rowNumber,
        account,
        transactionType,
        amount,
        status: 'mapped',
        reason: 'Roth 401k contribution basis mapped to transaction date (gated by employment status)',
        lotId: lot.id,
      });
      return;
    }

    if (normalizedAccount.includes('401k')) {
      const lot = {
        ...lotBase,
        source: '401k bucket',
        availableOn: calculate59_5Date(profile.dateOfBirth),
        employmentPlanId,
      };
      lots.push(lot);
      rowMappings.push({
        rowNumber,
        account,
        transactionType,
        amount,
        status: 'mapped',
        reason: '401k bucket mapped to age 59.5 pending Rule-of-55 detail',
        lotId: lot.id,
      });
      return;
    }

    warnings.push(`Row ${rowNumber}: unsupported mapping for ${account} / ${transactionType}`);
    rowMappings.push({
      rowNumber,
      account,
      transactionType,
      amount,
      status: 'warning',
      reason: 'Unsupported mapping rule for this row',
    });
  });

  return {
    lots,
    warnings,
    parsedRows: rows.length,
    skippedRows: rowMappings.filter((mapping) => mapping.status !== 'mapped').length,
    rowMappings,
  };
}
