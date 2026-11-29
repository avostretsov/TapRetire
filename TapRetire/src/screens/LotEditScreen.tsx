import { useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { ChipSelect } from '../components/ChipSelect';
import { formStyles } from '../components/formStyles';
import { TrackedAccount } from '../domain/accounts';
import {
  formatDate,
  formatIsoDate,
  parseIsoDate,
  parseMoneyInput,
  sanitizeMoneyInput,
} from '../domain/formatting';
import { buildLotFromDraft, findLotKind, getLotKindsForAccountType } from '../domain/lotKinds';
import { AccessLot, calculate59_5Date, RetirementProfile } from '../domain/penaltyFree';
import { createId } from '../domain/userData';

type LotEditScreenProps = {
  account: TrackedAccount;
  profile: RetirementProfile;
  lot?: AccessLot;
  onSave: (lot: AccessLot) => void;
  onDelete: (lotId: string) => void;
  onBack: () => void;
};

export function LotEditScreen({ account, profile, lot, onSave, onDelete, onBack }: LotEditScreenProps) {
  const kinds = getLotKindsForAccountType(account.type);
  const existingKind = lot ? findLotKind(lot.source, account.type) : undefined;
  const [kindSource, setKindSource] = useState<string | null>(
    lot ? (existingKind?.source ?? null) : (kinds[0]?.source ?? null),
  );
  const [label, setLabel] = useState(lot?.label ?? '');
  const [amount, setAmount] = useState(lot ? String(lot.amount) : '');
  const [date, setDate] = useState(() => {
    const initial = lot?.convertedOn ?? (existingKind?.dateMode === 'entered' ? lot?.availableOn : undefined);
    return initial ? formatIsoDate(initial) : '';
  });
  const [taxable, setTaxable] = useState(
    typeof lot?.taxableConversionPortion === 'number' ? String(lot.taxableConversionPortion) : '',
  );
  const [isContingent, setIsContingent] = useState(lot?.isContingent ?? false);
  const [notes, setNotes] = useState(lot?.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  const kind = kinds.find((candidate) => candidate.source === kindSource);
  const isPlanAccount = Boolean(account.employmentPlanId);

  function save() {
    if (!kind) {
      setError('Pick what kind of money this is.');
      return;
    }
    const parsedAmount = parseMoneyInput(amount);
    if (parsedAmount === null || parsedAmount <= 0) {
      setError('Enter an amount greater than $0.');
      return;
    }
    let parsedDate: Date | null = null;
    if (kind.dateMode !== 'age59_5') {
      parsedDate = parseIsoDate(date);
      if (!parsedDate) {
        setError('Enter the date as YYYY-MM-DD.');
        return;
      }
    }
    const parsedTaxable = kind.dateMode === 'converted' ? parseMoneyInput(taxable) : null;

    onSave(
      buildLotFromDraft(
        lot?.id ?? createId('lot'),
        {
          kind,
          label,
          amount: parsedAmount,
          date: parsedDate,
          taxableConversionPortion: parsedTaxable ?? undefined,
          isContingent,
          notes,
        },
        profile,
        account.employmentPlanId
          ? { employmentPlanId: account.employmentPlanId }
          : { iraAccountId: account.id },
      ),
    );
  }

  function confirmDelete() {
    if (!lot) {
      return;
    }
    Alert.alert('Delete this lot?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => onDelete(lot.id) },
    ]);
  }

  return (
    <ScrollView
      style={formStyles.container}
      contentContainerStyle={formStyles.contentContainer}
      keyboardShouldPersistTaps="handled"
    >
      <Pressable onPress={onBack} style={formStyles.backButton}>
        <Text style={formStyles.backButtonText}>← Back</Text>
      </Pressable>
      <Text style={formStyles.heading}>{lot ? 'Edit lot' : 'Add lot'}</Text>
      <Text style={formStyles.subheading}>{account.name}</Text>

      <View style={formStyles.card}>
        <Text style={formStyles.label}>Kind of money</Text>
        {lot && !existingKind ? (
          <Text style={formStyles.help}>Saved as “{lot.source}”. Pick a kind below to edit it.</Text>
        ) : null}
        <ChipSelect
          options={kinds.map((candidate) => ({ value: candidate.source, label: candidate.label }))}
          value={kindSource}
          onChange={setKindSource}
        />

        <Text style={formStyles.label}>Label (optional)</Text>
        <TextInput style={formStyles.input} value={label} onChangeText={setLabel} placeholder={kind?.label ?? ''} />

        <Text style={formStyles.label}>Amount</Text>
        <TextInput
          style={formStyles.input}
          value={amount}
          onChangeText={(value) => setAmount(sanitizeMoneyInput(value))}
          placeholder="0.00"
          keyboardType="decimal-pad"
        />

        {kind?.dateMode === 'entered' ? (
          <>
            <Text style={formStyles.label}>Date contributed (YYYY-MM-DD)</Text>
            <TextInput
              style={formStyles.input}
              value={date}
              onChangeText={setDate}
              placeholder="2024-02-09"
              keyboardType="numbers-and-punctuation"
            />
            {isPlanAccount ? (
              <Text style={formStyles.help}>
                Counts once you leave this employer and roll it into a Roth IRA.
              </Text>
            ) : null}
          </>
        ) : null}

        {kind?.dateMode === 'converted' ? (
          <>
            <Text style={formStyles.label}>Conversion date (YYYY-MM-DD)</Text>
            <TextInput
              style={formStyles.input}
              value={date}
              onChangeText={setDate}
              placeholder="2024-12-30"
              keyboardType="numbers-and-punctuation"
            />
            <Text style={formStyles.label}>Part taxed at conversion (optional)</Text>
            <TextInput
              style={formStyles.input}
              value={taxable}
              onChangeText={(value) => setTaxable(sanitizeMoneyInput(value))}
              placeholder="Leave blank if unknown"
              keyboardType="decimal-pad"
            />
            <Text style={formStyles.help}>
              From Form 8606 or box 2a of Form 1099-R. Only this part waits 5 years; blank locks the
              whole amount.
            </Text>
          </>
        ) : null}

        {kind?.dateMode === 'age59_5' ? (
          <Text style={formStyles.help}>
            Penalty-free from your 59½ date, {formatDate(calculate59_5Date(profile.dateOfBirth))}.
          </Text>
        ) : null}

        {isPlanAccount ? (
          <View style={formStyles.switchRow}>
            <Text style={formStyles.label}>Not vested yet</Text>
            <Switch value={isContingent} onValueChange={setIsContingent} />
          </View>
        ) : null}

        <Text style={formStyles.label}>Notes (optional)</Text>
        <TextInput style={formStyles.input} value={notes} onChangeText={setNotes} multiline />
      </View>

      {error ? <Text style={formStyles.error}>{error}</Text> : null}
      <Pressable style={formStyles.primaryButton} onPress={save}>
        <Text style={formStyles.primaryButtonText}>Save</Text>
      </Pressable>
      {lot ? (
        <Pressable style={formStyles.dangerButton} onPress={confirmDelete}>
          <Text style={formStyles.dangerButtonText}>Delete lot</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}
