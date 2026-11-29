import { useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { ChipSelect } from '../components/ChipSelect';
import { formStyles } from '../components/formStyles';
import { IraAccount } from '../domain/accounts';
import { formatIsoDate, parseIsoDate } from '../domain/formatting';
import { EmploymentPlan } from '../domain/penaltyFree';
import { createId } from '../domain/userData';

export type AccountEditTarget = { kind: 'ira' | 'plan'; id?: string };

type AccountEditScreenProps = {
  target: AccountEditTarget;
  iraAccount?: IraAccount;
  employmentPlan?: EmploymentPlan;
  onSaveIra: (account: IraAccount) => void;
  onSavePlan: (plan: EmploymentPlan) => void;
  onDelete: () => void;
  onBack: () => void;
};

export function AccountEditScreen({
  target,
  iraAccount,
  employmentPlan,
  onSaveIra,
  onSavePlan,
  onDelete,
  onBack,
}: AccountEditScreenProps) {
  const isEditing = Boolean(target.id);
  const [error, setError] = useState<string | null>(null);

  const [iraType, setIraType] = useState<IraAccount['type']>(iraAccount?.type ?? 'Roth IRA');
  const [iraProvider, setIraProvider] = useState(iraAccount?.providerName ?? '');
  const [iraName, setIraName] = useState(iraAccount?.name ?? '');
  const [firstTaxYear, setFirstTaxYear] = useState(
    typeof iraAccount?.firstTaxYear === 'number' ? String(iraAccount.firstTaxYear) : '',
  );

  const [employerName, setEmployerName] = useState(employmentPlan?.employerName ?? '');
  const [planProvider, setPlanProvider] = useState(employmentPlan?.providerName ?? '');
  const [planType, setPlanType] = useState<EmploymentPlan['planType']>(employmentPlan?.planType ?? '401k');
  const [status, setStatus] = useState<EmploymentPlan['status']>(employmentPlan?.status ?? 'current');
  const [terminationDate, setTerminationDate] = useState(
    employmentPlan?.terminationDate ? formatIsoDate(employmentPlan.terminationDate) : '',
  );
  const [hasRoth401k, setHasRoth401k] = useState(employmentPlan?.hasRoth401k ?? false);
  const [hasAfterTax401k, setHasAfterTax401k] = useState(employmentPlan?.hasAfterTax401k ?? false);

  function saveIra() {
    const provider = iraProvider.trim();
    if (!provider) {
      setError('Enter the provider, for example Vanguard.');
      return;
    }
    let taxYear: number | undefined;
    if (iraType === 'Roth IRA' && firstTaxYear.trim()) {
      taxYear = Number(firstTaxYear);
      if (!Number.isInteger(taxYear) || taxYear < 1998 || taxYear > new Date().getFullYear() + 1) {
        setError('First tax year must be a year from 1998 onward.');
        return;
      }
    }
    onSaveIra({
      id: iraAccount?.id ?? createId('ira'),
      name: iraName.trim() || `${provider} ${iraType}`,
      type: iraType,
      providerName: provider,
      ...(taxYear ? { firstTaxYear: taxYear } : {}),
    });
  }

  function savePlan() {
    const employer = employerName.trim();
    if (!employer) {
      setError('Enter the employer name.');
      return;
    }
    let separation: Date | undefined;
    if (status === 'terminated') {
      const parsed = parseIsoDate(terminationDate);
      if (!parsed) {
        setError('Enter the separation date as YYYY-MM-DD.');
        return;
      }
      separation = parsed;
    }
    onSavePlan({
      ...(employmentPlan ?? {}),
      id: employmentPlan?.id ?? createId('plan'),
      employerName: employer,
      providerName: planProvider.trim() || undefined,
      planType,
      status,
      terminationDate: separation,
      hasRoth401k,
      hasAfterTax401k,
    });
  }

  function confirmDelete() {
    Alert.alert('Delete this account?', 'Its lots are deleted too. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: onDelete },
    ]);
  }

  const title =
    target.kind === 'ira'
      ? isEditing
        ? 'Edit IRA'
        : 'Add IRA'
      : isEditing
        ? 'Edit employer plan'
        : 'Add employer plan';

  return (
    <ScrollView
      style={formStyles.container}
      contentContainerStyle={formStyles.contentContainer}
      keyboardShouldPersistTaps="handled"
    >
      <Pressable onPress={onBack} style={formStyles.backButton}>
        <Text style={formStyles.backButtonText}>← Back</Text>
      </Pressable>
      <Text style={formStyles.heading}>{title}</Text>

      {target.kind === 'ira' ? (
        <View style={formStyles.card}>
          <Text style={formStyles.label}>Type</Text>
          <ChipSelect
            options={[
              { value: 'Roth IRA', label: 'Roth IRA' },
              { value: 'Traditional IRA', label: 'Traditional IRA' },
            ]}
            value={iraType}
            onChange={setIraType}
          />
          <Text style={formStyles.label}>Provider</Text>
          <TextInput style={formStyles.input} value={iraProvider} onChangeText={setIraProvider} placeholder="Vanguard" />
          <Text style={formStyles.label}>Account name (optional)</Text>
          <TextInput
            style={formStyles.input}
            value={iraName}
            onChangeText={setIraName}
            placeholder={`${iraProvider.trim() || 'Provider'} ${iraType}`}
          />
          {iraType === 'Roth IRA' ? (
            <>
              <Text style={formStyles.label}>First tax year contributed (optional)</Text>
              <TextInput
                style={formStyles.input}
                value={firstTaxYear}
                onChangeText={(value) => setFirstTaxYear(value.replace(/[^0-9]/g, '').slice(0, 4))}
                placeholder="2023"
                keyboardType="number-pad"
              />
              <Text style={formStyles.help}>
                Your earliest Roth IRA starts the 5-year clock for tax-free earnings.
              </Text>
            </>
          ) : null}
        </View>
      ) : (
        <View style={formStyles.card}>
          <Text style={formStyles.label}>Employer</Text>
          <TextInput style={formStyles.input} value={employerName} onChangeText={setEmployerName} placeholder="Acme Corp" />
          <Text style={formStyles.label}>Plan provider (optional)</Text>
          <TextInput style={formStyles.input} value={planProvider} onChangeText={setPlanProvider} placeholder="Vanguard" />
          <Text style={formStyles.label}>Plan type</Text>
          <ChipSelect
            options={[
              { value: '401k', label: '401(k)' },
              { value: '403b', label: '403(b)' },
              { value: '457', label: '457' },
            ]}
            value={planType}
            onChange={setPlanType}
          />
          <Text style={formStyles.label}>Employment</Text>
          <ChipSelect
            options={[
              { value: 'current', label: 'Current employer' },
              { value: 'terminated', label: 'Left this job' },
            ]}
            value={status}
            onChange={setStatus}
          />
          {status === 'terminated' ? (
            <>
              <Text style={formStyles.label}>Separation date (YYYY-MM-DD)</Text>
              <TextInput
                style={formStyles.input}
                value={terminationDate}
                onChangeText={setTerminationDate}
                placeholder="2024-12-31"
                keyboardType="numbers-and-punctuation"
              />
            </>
          ) : null}
          <View style={formStyles.switchRow}>
            <Text style={formStyles.label}>Has Roth 401(k) money</Text>
            <Switch value={hasRoth401k} onValueChange={setHasRoth401k} />
          </View>
          <View style={formStyles.switchRow}>
            <Text style={formStyles.label}>Has after-tax money</Text>
            <Switch value={hasAfterTax401k} onValueChange={setHasAfterTax401k} />
          </View>
          <Text style={formStyles.help}>Rule of 55 and conversion options are in Settings.</Text>
        </View>
      )}

      {error ? <Text style={formStyles.error}>{error}</Text> : null}
      <Pressable
        style={formStyles.primaryButton}
        onPress={() => {
          setError(null);
          if (target.kind === 'ira') {
            saveIra();
          } else {
            savePlan();
          }
        }}
      >
        <Text style={formStyles.primaryButtonText}>Save</Text>
      </Pressable>
      {isEditing ? (
        <Pressable style={formStyles.dangerButton} onPress={confirmDelete}>
          <Text style={formStyles.dangerButtonText}>Delete account</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}
