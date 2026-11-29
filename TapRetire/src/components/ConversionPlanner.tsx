import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  calculateConversionTax,
  FILING_STATUS_LABELS,
  FilingStatus,
  TaxInputs,
} from '../domain/federalTax';
import { formatCurrency, formatDate } from '../domain/formatting';
import { AccessLot, calculateConversionWhatIf } from '../domain/penaltyFree';

type ConversionTiming = 'thisYear' | 'nextYear';

type ConversionPlannerProps = {
  // The most that can be converted: the pre-tax money the plan lets out.
  maxAmount: number;
  lots: AccessLot[];
  asOfDate: Date;
  age59_5Date: Date;
  taxInputs?: TaxInputs;
  onTaxInputsChange: (inputs: TaxInputs) => void;
};

function sanitizeMoney(value: string): string {
  const [whole = '', ...rest] = value.replace(/[^0-9.]/g, '').split('.');
  return rest.length === 0 ? whole : `${whole}.${rest.join('').slice(0, 2)}`;
}

function parseMoney(value: string): number | undefined {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

function percent(rate: number): string {
  return `${Math.round(rate * 1000) / 10}%`;
}

export function ConversionPlanner({
  maxAmount,
  lots,
  asOfDate,
  age59_5Date,
  taxInputs,
  onTaxInputsChange,
}: ConversionPlannerProps) {
  const [timing, setTiming] = useState<ConversionTiming>('thisYear');
  // Empty means the full amount.
  const [amountText, setAmountText] = useState('');
  const [filingStatus, setFilingStatus] = useState<FilingStatus | undefined>(taxInputs?.filingStatus);
  const [incomeTexts, setIncomeTexts] = useState<Record<number, string>>(() =>
    Object.fromEntries(
      Object.entries(taxInputs?.incomeByYear ?? {}).map(([year, income]) => [year, String(income)]),
    ),
  );
  const [itemizedText, setItemizedText] = useState(
    taxInputs?.itemizedDeductions ? String(taxInputs.itemizedDeductions) : '',
  );
  const [showChecklist, setShowChecklist] = useState(false);

  const dates: Record<ConversionTiming, Date> = {
    thisYear: asOfDate,
    nextYear: new Date(asOfDate.getFullYear() + 1, 0, 1),
  };
  const convertedOn = dates[timing];
  const taxYear = convertedOn.getFullYear();
  const amount = Math.min(maxAmount, parseMoney(amountText) ?? maxAmount);

  function buildInputs(
    status: FilingStatus | undefined,
    incomes: Record<number, string>,
    itemized: string,
  ): TaxInputs | undefined {
    if (!status) {
      return undefined;
    }
    const incomeByYear: Record<number, number> = {};
    Object.entries(incomes).forEach(([year, text]) => {
      const income = parseMoney(text);
      if (income !== undefined) {
        incomeByYear[Number(year)] = income;
      }
    });
    const itemizedDeductions = parseMoney(itemized);
    return { filingStatus: status, incomeByYear, itemizedDeductions: itemizedDeductions || undefined };
  }

  function save(status: FilingStatus | undefined, incomes: Record<number, string>, itemized: string) {
    const next = buildInputs(status, incomes, itemized);
    if (next) {
      onTaxInputsChange(next);
    }
  }

  const inputs = buildInputs(filingStatus, incomeTexts, itemizedText);
  const hasIncome = inputs !== undefined && inputs.incomeByYear[taxYear] !== undefined;
  const tax = hasIncome ? calculateConversionTax(inputs, taxYear, amount) : null;
  const room = tax?.roomAtCurrentRate ?? null;
  const canFillBracket = tax !== null && room !== null && room > 0 && room < maxAmount;
  const whatIf = amount > 0 ? calculateConversionWhatIf(lots, amount, convertedOn, age59_5Date) : null;

  return (
    <View>
      <View style={styles.chipRow}>
        {(['thisYear', 'nextYear'] as ConversionTiming[]).map((option) => (
          <Pressable
            key={option}
            onPress={() => setTiming(option)}
            style={[styles.chip, timing === option ? styles.chipActive : null]}
          >
            <Text style={[styles.chipText, timing === option ? styles.chipTextActive : null]}>
              {option === 'thisYear'
                ? `Convert now (${dates.thisYear.getFullYear()})`
                : `Convert Jan 1, ${dates.nextYear.getFullYear()}`}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>Amount to convert</Text>
      <TextInput
        style={styles.input}
        value={amountText}
        onChangeText={(value) => setAmountText(sanitizeMoney(value))}
        placeholder={`All: ${formatCurrency(maxAmount)}`}
        keyboardType="decimal-pad"
      />
      <View style={styles.chipRow}>
        <Pressable onPress={() => setAmountText('')} style={styles.chip}>
          <Text style={styles.chipText}>All</Text>
        </Pressable>
        {canFillBracket && tax && room !== null ? (
          <Pressable onPress={() => setAmountText(String(room))} style={styles.chip}>
            <Text style={styles.chipText}>
              {tax.currentRate === 0
                ? `Use unused deduction: ${formatCurrency(room)}`
                : `Stay at ${percent(tax.currentRate)}: ${formatCurrency(room)}`}
            </Text>
          </Pressable>
        ) : null}
      </View>

      <Text style={styles.label}>Filing status</Text>
      <View style={styles.chipRow}>
        {(Object.keys(FILING_STATUS_LABELS) as FilingStatus[]).map((status) => (
          <Pressable
            key={status}
            onPress={() => {
              setFilingStatus(status);
              save(status, incomeTexts, itemizedText);
            }}
            style={[styles.chip, filingStatus === status ? styles.chipActive : null]}
          >
            <Text style={[styles.chipText, filingStatus === status ? styles.chipTextActive : null]}>
              {FILING_STATUS_LABELS[status]}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>{taxYear} income before converting</Text>
      <TextInput
        style={styles.input}
        value={incomeTexts[taxYear] ?? ''}
        onChangeText={(value) => {
          const next = { ...incomeTexts, [taxYear]: sanitizeMoney(value) };
          setIncomeTexts(next);
          save(filingStatus, next, itemizedText);
        }}
        placeholder="Wages (W-2 box 1) plus other income"
        keyboardType="decimal-pad"
      />
      <Text style={styles.label}>Itemized deductions (leave empty for the standard deduction)</Text>
      <TextInput
        style={styles.input}
        value={itemizedText}
        onChangeText={(value) => {
          const next = sanitizeMoney(value);
          setItemizedText(next);
          save(filingStatus, incomeTexts, next);
        }}
        placeholder="Optional"
        keyboardType="decimal-pad"
      />

      {amount <= 0 ? <Text style={styles.text}>Enter an amount to see what converting it does.</Text> : null}

      {amount > 0 && !tax ? (
        <Text style={styles.text}>
          Choose a filing status and enter your {taxYear} income to see the federal tax on{' '}
          {formatCurrency(amount)}.
        </Text>
      ) : null}

      {amount > 0 && tax ? (
        <>
          <Text style={styles.headline}>
            Federal tax on {formatCurrency(amount)}: {formatCurrency(tax.tax)}
          </Text>
          {tax.slices.map((slice) => (
            <Text key={slice.rate} style={styles.text}>
              {slice.rate === 0
                ? `${formatCurrency(slice.amount)} covered by unused deduction: no tax`
                : `${formatCurrency(slice.amount)} at ${percent(slice.rate)}: ${formatCurrency(slice.tax)}`}
            </Text>
          ))}
          {room !== null && tax.nextRate !== null ? (
            <Text style={styles.text}>
              {amount <= room
                ? `Stays within ${percent(tax.currentRate)}. Room before ${percent(tax.nextRate)} starts: ${formatCurrency(room)}.`
                : `Only the first ${formatCurrency(room)} fits at ${percent(tax.currentRate)}; the rest is taxed higher.`}
            </Text>
          ) : null}
          <Text style={styles.note}>
            {tax.tableYear === taxYear
              ? `${taxYear} brackets`
              : `${taxYear} brackets are not published yet, so ${tax.tableYear} brackets are used`}{' '}
            ({tax.tableSource}), {tax.usesStandardDeduction ? 'standard' : 'itemized'} deduction{' '}
            {formatCurrency(tax.deduction)}. Treats all income as ordinary; state tax is not included.
          </Text>
          {tax.crossesNiitThreshold ? (
            <Text style={styles.warning}>
              This lifts income past {formatCurrency(tax.niitThreshold)}. Above that, a 3.8% tax applies to
              investment income (interest, dividends, gains). The conversion itself is not taxed by it.
            </Text>
          ) : null}
        </>
      ) : null}

      {whatIf ? (
        <>
          <Text style={styles.text}>
            Converted money is penalty-free from {formatDate(whatIf.penaltyFreeOn)}.
          </Text>
          <Text style={styles.text}>
            {whatIf.availableAfter === whatIf.availableBefore
              ? `Penalty-free money stays at ${formatCurrency(whatIf.availableBefore)}.`
              : `Penalty-free money drops from ${formatCurrency(whatIf.availableBefore)} to ${formatCurrency(whatIf.availableAfter)}: the taxed conversion locks its year.`}
          </Text>
          {whatIf.heldBackAmount > 0 ? (
            <Text style={styles.text}>
              {whatIf.penaltyAfter === whatIf.penaltyBefore
                ? `Reaching the ${formatCurrency(whatIf.heldBackAmount)} of conversions already held back still costs ${formatCurrency(whatIf.penaltyBefore)}: this conversion comes out after them.`
                : `Reaching the ${formatCurrency(whatIf.heldBackAmount)} of conversions already held back would cost ${formatCurrency(whatIf.penaltyAfter)} instead of ${formatCurrency(whatIf.penaltyBefore)}, but only if you withdraw them before they unlock: the taxed conversion comes out ahead of them.`}
            </Text>
          ) : null}
        </>
      ) : null}

      <Pressable onPress={() => setShowChecklist((value) => !value)}>
        <Text style={styles.toggle}>Before you convert {showChecklist ? '▲' : '▼'}</Text>
      </Pressable>
      {showChecklist ? (
        <>
          <Text style={styles.text}>• A conversion cannot be undone once made.</Text>
          <Text style={styles.text}>
            • No tax is withheld unless you ask. Cover it with withholding or estimated payments to avoid an
            underpayment penalty.
          </Text>
          <Text style={styles.text}>
            • Pay the tax from money outside retirement accounts. Tax taken out of the converted money before
            59½ counts as an early withdrawal.
          </Text>
          <Text style={styles.text}>
            • Send the money straight from the plan to a Roth IRA. Pre-tax money left in a Traditional IRA on
            Dec 31 makes backdoor Roth conversions partly taxable that year.
          </Text>
          <Text style={styles.text}>
            • Converting part leaves the rest in the plan, to convert in a later, lower-income year.
          </Text>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
    marginBottom: 8,
  },
  chip: {
    borderWidth: 1,
    borderColor: '#bfdbfe',
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 8,
    backgroundColor: '#ffffff',
  },
  chipActive: {
    backgroundColor: '#2563eb',
    borderColor: '#2563eb',
  },
  chipText: {
    fontSize: 11,
    color: '#1e3a8a',
  },
  chipTextActive: {
    color: '#ffffff',
  },
  label: {
    fontSize: 12,
    color: '#475569',
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    color: '#0f172a',
    marginBottom: 8,
    backgroundColor: '#ffffff',
  },
  headline: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
    marginTop: 4,
    marginBottom: 2,
  },
  text: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 2,
  },
  note: {
    fontSize: 11,
    color: '#94a3b8',
    marginBottom: 6,
  },
  warning: {
    fontSize: 12,
    color: '#9a3412',
    marginBottom: 6,
  },
  toggle: {
    fontSize: 12,
    color: '#1d4ed8',
    fontWeight: '600',
    marginTop: 6,
    marginBottom: 6,
  },
});
