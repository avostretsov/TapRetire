import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { TrackedAccount } from '../domain/accounts';
import { AccessLot, ConversionUnlock, getLockedConversionAmount } from '../domain/penaltyFree';
import { formatCurrency, formatDate } from '../domain/formatting';

type AccountDetailScreenProps = {
  account: TrackedAccount;
  lots: AccessLot[];
  // Computed across all accounts, because conversion ordering spans every Roth IRA.
  conversionUnlocks: Record<string, ConversionUnlock>;
  onLotsChange: (lots: AccessLot[]) => void;
  onEditAccount: () => void;
  onAddLot: () => void;
  onEditLot: (lotId: string) => void;
  onBack: () => void;
};

function sanitizeMoneyInput(value: string): string {
  const stripped = value.replace(/[^0-9.]/g, '');
  const [whole = '', ...fractionParts] = stripped.split('.');
  const fraction = fractionParts.join('');
  if (fractionParts.length === 0) {
    return whole;
  }
  return `${whole}.${fraction.slice(0, 2)}`;
}

function parseMoneyInput(value: string): number | null {
  if (!value.trim()) {
    return null;
  }
  const parsed = Number.parseFloat(value.replace(/[$,\s]/g, ''));
  return Number.isFinite(parsed) ? parsed : null;
}

export function AccountDetailScreen({
  account,
  lots,
  conversionUnlocks,
  onLotsChange,
  onEditAccount,
  onAddLot,
  onEditLot,
  onBack,
}: AccountDetailScreenProps) {
  const [amountInputs, setAmountInputs] = useState<Record<string, string>>({});
  const [taxableInputs, setTaxableInputs] = useState<Record<string, string>>({});
  const [noteInputs, setNoteInputs] = useState<Record<string, string>>({});

  useEffect(() => {
    setAmountInputs(
      lots.reduce<Record<string, string>>((acc, lot) => {
        acc[lot.id] = String(lot.amount);
        return acc;
      }, {}),
    );

    setTaxableInputs(
      lots.reduce<Record<string, string>>((acc, lot) => {
        acc[lot.id] =
          typeof lot.taxableConversionPortion === 'number'
            ? String(lot.taxableConversionPortion)
            : '';
        return acc;
      }, {}),
    );

    setNoteInputs(
      lots.reduce<Record<string, string>>((acc, lot) => {
        acc[lot.id] = lot.notes ?? '';
        return acc;
      }, {}),
    );
  }, [lots]);

  const groupedLots = useMemo(() => {
    const groups = lots.reduce<Record<string, AccessLot[]>>((acc, lot) => {
      const key = lot.source;
      if (!acc[key]) {
        acc[key] = [];
      }
      acc[key].push(lot);
      return acc;
    }, {});

    return Object.entries(groups)
      .map(([moneyType, grouped]) => ({
        moneyType,
        total: grouped.reduce((sum, lot) => sum + lot.amount, 0),
        lots: grouped,
      }))
      .sort((a, b) => b.total - a.total);
  }, [lots]);

  const asOfDate = useMemo(() => new Date(), []);
  const availabilityLots = useMemo(
    () =>
      lots.map((lot) =>
        conversionUnlocks[lot.id] ? { ...lot, availableOn: conversionUnlocks[lot.id].unlockOn } : lot,
      ),
    [lots, conversionUnlocks],
  );
  const availableNowLots = useMemo(
    () =>
      availabilityLots.filter(
        (lot) => !lot.isContingent && lot.availableOn.getTime() <= asOfDate.getTime(),
      ),
    [availabilityLots, asOfDate],
  );
  const lockedLots = useMemo(
    () =>
      availabilityLots.filter(
        (lot) => !lot.isContingent && lot.availableOn.getTime() > asOfDate.getTime(),
      ),
    [availabilityLots, asOfDate],
  );
  const contingentLots = useMemo(() => lots.filter((lot) => lot.isContingent), [lots]);

  const availableNowAmount = availableNowLots.reduce((sum, lot) => sum + lot.amount, 0);
  const lockedAmount = lockedLots.reduce((sum, lot) => sum + lot.amount, 0);
  const contingentAmount = contingentLots.reduce((sum, lot) => sum + lot.amount, 0);

  const availabilityTimeline = useMemo(() => {
    const grouped = lockedLots.reduce<Record<number, number>>((acc, lot) => {
      const key = new Date(
        lot.availableOn.getFullYear(),
        lot.availableOn.getMonth(),
        lot.availableOn.getDate(),
      ).getTime();
      acc[key] = (acc[key] ?? 0) + lot.amount;
      return acc;
    }, {});

    return Object.entries(grouped)
      .map(([timestamp, amount]) => ({
        timestamp: Number(timestamp),
        dateLabel: formatDate(new Date(Number(timestamp))),
        amount,
      }))
      .sort((first, second) => first.timestamp - second.timestamp);
  }, [lockedLots]);
  const nextUnlock = availabilityTimeline[0];

  const accountTotal = lots.reduce((sum, lot) => sum + lot.amount, 0);

  function getLotAvailabilityLabel(lot: AccessLot): string {
    if (lot.isContingent) {
      return 'Status: Contingent / unvested (excluded from projections by default)';
    }

    const unlock = conversionUnlocks[lot.id];
    if (lot.convertedOn && unlock) {
      if (unlock.unlockOn.getTime() <= asOfDate.getTime()) {
        return lot.availableOn.getTime() > asOfDate.getTime()
          ? `Status: Available now (5-year window ends ${formatDate(lot.availableOn)}, $0 taxed in its year)`
          : 'Status: Available now';
      }
      const reason =
        unlock.blockingYear === lot.convertedOn.getFullYear()
          ? `${formatCurrency(getLockedConversionAmount(lot))} taxed at conversion in its year`
          : `${unlock.blockingYear} conversions include a taxed part, which comes out first`;
      return `Status: Locked until ${formatDate(unlock.unlockOn)} (${reason})`;
    }

    if (lot.availableOn.getTime() <= asOfDate.getTime()) {
      return 'Status: Available now';
    }

    return `Status: Locked until ${formatDate(lot.availableOn)}`;
  }

  function updateLot(lotId: string, updater: (lot: AccessLot) => AccessLot) {
    const updatedLots = lots.map((lot) => (lot.id === lotId ? updater(lot) : lot));
    onLotsChange(updatedLots);
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
      keyboardShouldPersistTaps="handled"
    >
      <Pressable onPress={onBack} style={styles.backButton}>
        <Text style={styles.backButtonText}>← Back</Text>
      </Pressable>

      <Text style={styles.heading}>{account.name}</Text>
      <Text style={styles.amount}>{formatCurrency(accountTotal)}</Text>
      <Text style={styles.meta}>Type: {account.type}</Text>
      <Text style={styles.meta}>Provider: {account.providerName}</Text>
      {account.employerName ? <Text style={styles.meta}>Employer: {account.employerName}</Text> : null}
      {account.openedLabel ? <Text style={styles.meta}>{account.openedLabel}</Text> : null}
      <View style={styles.actionRow}>
        <Pressable style={styles.actionButton} onPress={onAddLot}>
          <Text style={styles.actionButtonText}>Add lot</Text>
        </Pressable>
        <Pressable style={styles.actionButtonSecondary} onPress={onEditAccount}>
          <Text style={styles.actionButtonSecondaryText}>Edit account</Text>
        </Pressable>
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Availability</Text>
        <Text style={styles.meta}>As of: {formatDate(asOfDate)}</Text>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Available now</Text>
          <Text style={styles.summaryValue}>{formatCurrency(availableNowAmount)}</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Locked</Text>
          <Text style={styles.summaryValue}>{formatCurrency(lockedAmount)}</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Contingent / unvested</Text>
          <Text style={styles.summaryValue}>{formatCurrency(contingentAmount)}</Text>
        </View>
      </View>

      <View style={styles.nextUnlockCard}>
        <Text style={styles.nextUnlockTitle}>Next unlock</Text>
        {nextUnlock ? (
          <>
            <Text style={styles.nextUnlockAmount}>{formatCurrency(nextUnlock.amount)}</Text>
            <Text style={styles.nextUnlockDate}>{nextUnlock.dateLabel}</Text>
          </>
        ) : (
          <Text style={styles.nextUnlockDate}>No upcoming unlock dates</Text>
        )}
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Unlock timeline</Text>
        {availabilityTimeline.length === 0 ? (
          <Text style={styles.emptyText}>No future unlocks for this account.</Text>
        ) : (
          availabilityTimeline.map((entry) => (
            <View key={entry.timestamp} style={styles.groupRow}>
              <Text style={styles.groupTitle}>{entry.dateLabel}</Text>
              <Text style={styles.groupAmount}>{formatCurrency(entry.amount)}</Text>
            </View>
          ))
        )}
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Money-type breakdown</Text>
        {groupedLots.length === 0 ? (
          <Text style={styles.emptyText}>No lots mapped yet (currently $0).</Text>
        ) : (
          groupedLots.map((group) => (
            <View key={group.moneyType} style={styles.groupRow}>
              <Text style={styles.groupTitle}>{group.moneyType}</Text>
              <Text style={styles.groupAmount}>{formatCurrency(group.total)}</Text>
            </View>
          ))
        )}
      </View>

      {lots.map((lot) => (
        <View key={lot.id} style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>{lot.label}</Text>
          <Text style={styles.meta}>Money type: {lot.source}</Text>
          {lot.convertedOn ? (
            <Text style={styles.meta}>Converted on: {formatDate(lot.convertedOn)}</Text>
          ) : (
            <Text style={styles.meta}>Available on: {formatDate(lot.availableOn)}</Text>
          )}
          <Text style={styles.meta}>{getLotAvailabilityLabel(lot)}</Text>
          <Pressable onPress={() => onEditLot(lot.id)}>
            <Text style={styles.editLink}>Edit type, dates or delete</Text>
          </Pressable>

          <Text style={styles.label}>Amount</Text>
          <TextInput
            style={styles.input}
            value={amountInputs[lot.id] ?? ''}
            onChangeText={(value) =>
              setAmountInputs((current) => ({
                ...current,
                [lot.id]: sanitizeMoneyInput(value),
              }))
            }
            onBlur={() => {
              const value = amountInputs[lot.id] ?? '';
              const parsed = parseMoneyInput(value);
              if (parsed === null) {
                setAmountInputs((current) => ({ ...current, [lot.id]: String(lot.amount) }));
                return;
              }

              updateLot(lot.id, (currentLot) => ({
                ...currentLot,
                amount: Math.max(0, parsed),
              }));
            }}
            keyboardType="decimal-pad"
          />

          <Text style={styles.label}>Taxable conversion portion (optional)</Text>
          <TextInput
            style={styles.input}
            value={taxableInputs[lot.id] ?? ''}
            onChangeText={(value) =>
              setTaxableInputs((current) => ({
                ...current,
                [lot.id]: sanitizeMoneyInput(value),
              }))
            }
            onBlur={() => {
              const value = taxableInputs[lot.id] ?? '';
              const parsed = parseMoneyInput(value);
              if (parsed === null) {
                updateLot(lot.id, (currentLot) => {
                  const withoutTaxable = { ...currentLot };
                  delete withoutTaxable.taxableConversionPortion;
                  return withoutTaxable;
                });
                return;
              }

              updateLot(lot.id, (currentLot) => ({
                ...currentLot,
                taxableConversionPortion: Math.max(0, Math.min(currentLot.amount, parsed)),
              }));
            }}
            keyboardType="decimal-pad"
            placeholder="Leave blank if not set"
          />

          <View style={styles.switchRow}>
            <Text style={styles.label}>Contingent / unvested</Text>
            <Switch
              value={lot.isContingent ?? false}
              onValueChange={(value) =>
                updateLot(lot.id, (currentLot) => ({
                  ...currentLot,
                  isContingent: value,
                }))
              }
            />
          </View>

          <Text style={styles.label}>Notes</Text>
          <TextInput
            style={styles.multilineInput}
            value={noteInputs[lot.id] ?? ''}
            onChangeText={(value) =>
              setNoteInputs((current) => ({
                ...current,
                [lot.id]: value,
              }))
            }
            onBlur={() =>
              updateLot(lot.id, (currentLot) => ({
                ...currentLot,
                notes: noteInputs[lot.id]?.trim() ? noteInputs[lot.id].trim() : undefined,
              }))
            }
            multiline
            placeholder="Optional lot notes"
          />
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  contentContainer: {
    padding: 20,
    paddingBottom: 28,
  },
  backButton: {
    alignSelf: 'flex-start',
    marginBottom: 8,
  },
  backButtonText: {
    color: '#1d4ed8',
    fontSize: 14,
    fontWeight: '600',
  },
  heading: {
    fontSize: 24,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 6,
  },
  amount: {
    fontSize: 26,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 8,
  },
  meta: {
    fontSize: 12,
    color: '#475569',
    marginBottom: 2,
  },
  sectionCard: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 12,
    marginTop: 12,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 6,
  },
  emptyText: {
    fontSize: 12,
    color: '#64748b',
  },
  groupRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  groupTitle: {
    fontSize: 12,
    color: '#334155',
  },
  groupAmount: {
    fontSize: 12,
    color: '#334155',
    fontWeight: '600',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  summaryLabel: {
    fontSize: 12,
    color: '#334155',
  },
  summaryValue: {
    fontSize: 12,
    color: '#0f172a',
    fontWeight: '700',
  },
  label: {
    fontSize: 12,
    color: '#334155',
    marginTop: 8,
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: '#0f172a',
    backgroundColor: '#ffffff',
  },
  multilineInput: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: '#0f172a',
    backgroundColor: '#ffffff',
    minHeight: 68,
    textAlignVertical: 'top',
  },
  switchRow: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  actionButton: {
    backgroundColor: '#1d4ed8',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  actionButtonText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
  },
  actionButtonSecondary: {
    borderWidth: 1,
    borderColor: '#1d4ed8',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  actionButtonSecondaryText: {
    color: '#1d4ed8',
    fontSize: 13,
    fontWeight: '600',
  },
  editLink: {
    marginTop: 4,
    fontSize: 12,
    color: '#1d4ed8',
    fontWeight: '600',
  },
  nextUnlockCard: {
    borderWidth: 1,
    borderColor: '#bfdbfe',
    backgroundColor: '#eff6ff',
    borderRadius: 10,
    padding: 12,
    marginTop: 12,
  },
  nextUnlockTitle: {
    fontSize: 12,
    color: '#1e40af',
    fontWeight: '700',
    marginBottom: 4,
  },
  nextUnlockAmount: {
    fontSize: 20,
    color: '#1d4ed8',
    fontWeight: '700',
  },
  nextUnlockDate: {
    fontSize: 12,
    color: '#1e3a8a',
    marginTop: 2,
  },
});
