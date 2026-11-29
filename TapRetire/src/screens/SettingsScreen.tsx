import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { AccessLot, EmploymentPlan, RetirementProfile } from '../domain/penaltyFree';
import { ProRataInput } from '../domain/proRataAlert';
import { buildTrackedAccounts, IraAccount, resolveLotAccountId } from '../domain/accounts';
import { formatIsoDate, parseIsoDate } from '../domain/formatting';

type SettingsScreenProps = {
  profile: RetirementProfile;
  isDemo: boolean;
  iraAccounts: IraAccount[];
  employmentPlans: EmploymentPlan[];
  lots: AccessLot[];
  proRataInput: ProRataInput;
  onEmploymentPlansChange: (plans: EmploymentPlan[]) => void;
  onLotsChange: (lots: AccessLot[]) => void;
  onProRataInputChange: (input: ProRataInput) => void;
  onProfileChange: (profile: RetirementProfile) => void;
  onOpenAccount: (accountId: string) => void;
  onAddAccount: (kind: 'ira' | 'plan') => void;
  onResetData: () => void;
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

function formatMoneyInput(value: string): string {
  if (!value.trim()) {
    return '';
  }

  const parsed = parseMoneyInput(value);
  if (parsed === null) {
    return '';
  }

  return parsed.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export function SettingsScreen({
  profile,
  isDemo,
  iraAccounts,
  employmentPlans,
  lots,
  proRataInput,
  onProfileChange,
  onEmploymentPlansChange,
  onLotsChange,
  onProRataInputChange,
  onOpenAccount,
  onAddAccount,
  onResetData,
  onBack,
}: SettingsScreenProps) {
  const [nameInput, setNameInput] = useState(profile.displayName);
  const [dobInput, setDobInput] = useState(formatIsoDate(profile.dateOfBirth));
  const [dobError, setDobError] = useState<string | null>(null);
  const [showTaxableInfo, setShowTaxableInfo] = useState(false);
  const [showProRataWhyThisMatters, setShowProRataWhyThisMatters] = useState(false);
  const [showProRataInputs, setShowProRataInputs] = useState(
    proRataInput.traditionalIraPretaxBalance > 0,
  );
  const [proRataBalanceInput, setProRataBalanceInput] = useState(
    proRataInput.traditionalIraPretaxBalance > 0
      ? String(proRataInput.traditionalIraPretaxBalance)
      : '',
  );
  const editableConversionLots = lots.filter(
    (lot) =>
      lot.source.toLowerCase().includes('conversion') ||
      typeof lot.taxableConversionPortion === 'number',
  );
  const trackedAccounts = buildTrackedAccounts(employmentPlans, iraAccounts, lots);

  useEffect(() => {
    setProRataBalanceInput(
      proRataInput.traditionalIraPretaxBalance > 0
        ? String(proRataInput.traditionalIraPretaxBalance)
        : '',
    );
  }, [proRataInput.traditionalIraPretaxBalance]);

  function commitProfile() {
    const dateOfBirth = parseIsoDate(dobInput);
    if (!dateOfBirth) {
      setDobError('Use YYYY-MM-DD, for example 1980-06-15.');
      return;
    }
    setDobError(null);
    onProfileChange({ ...profile, displayName: nameInput.trim(), dateOfBirth });
  }

  function confirmReset() {
    Alert.alert(
      'Delete all data?',
      'This removes your profile, accounts and lots from this device. It cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: onResetData },
      ],
    );
  }

  function updateProRataBalanceInput(value: string) {
    const sanitized = sanitizeMoneyInput(value);
    setProRataBalanceInput(sanitized);
    const parsed = parseMoneyInput(sanitized);
    onProRataInputChange({
      traditionalIraPretaxBalance: parsed === null ? 0 : parsed,
    });
  }

  function updatePlanStatus(planId: string, isCurrent: boolean) {
    const updatedPlans = employmentPlans.map((plan) => {
      if (plan.id !== planId) {
        return plan;
      }

      if (isCurrent) {
        return {
          ...plan,
          status: 'current' as const,
          terminationDate: undefined,
        };
      }

      return {
        ...plan,
        status: 'terminated' as const,
        terminationDate: new Date(),
      };
    });

    onEmploymentPlansChange(updatedPlans);
  }

  function updatePlanConversionEligibility(planId: string, isAllowed: boolean) {
    const updatedPlans = employmentPlans.map((plan) => {
      if (plan.id !== planId) {
        return plan;
      }

      return {
        ...plan,
        allowsRolloverConversionToRoth: isAllowed,
      };
    });

    onEmploymentPlansChange(updatedPlans);
  }

  function updateRule55Eligibility(planId: string, isAllowed: boolean) {
    const updatedPlans = employmentPlans.map((plan) => {
      if (plan.id !== planId) {
        return plan;
      }

      if (plan.status !== 'current') {
        return {
          ...plan,
          allowsRule55Withdrawals: false,
          allowsRule55OnRolledInFunds: false,
        };
      }

      return {
        ...plan,
        allowsRule55Withdrawals: isAllowed,
        allowsRule55OnRolledInFunds: isAllowed ? plan.allowsRule55OnRolledInFunds : false,
      };
    });

    onEmploymentPlansChange(updatedPlans);
  }

  function updateRule55RolledInEligibility(planId: string, isAllowed: boolean) {
    const updatedPlans = employmentPlans.map((plan) => {
      if (plan.id !== planId) {
        return plan;
      }

      const canConfigure = plan.status === 'current' && (plan.allowsRule55Withdrawals ?? false);
      return {
        ...plan,
        allowsRule55OnRolledInFunds: canConfigure ? isAllowed : false,
      };
    });

    onEmploymentPlansChange(updatedPlans);
  }

  function updateLotTaxableConversionPortion(lotId: string, input: string) {
    const parsed = parseMoneyInput(input);
    const updatedLots = lots.map((lot) => {
      if (lot.id !== lotId) {
        return lot;
      }

      if (parsed === null) {
        const lotWithoutTaxablePortion = { ...lot };
        delete lotWithoutTaxablePortion.taxableConversionPortion;
        return lotWithoutTaxablePortion;
      }

      const bounded = Math.max(0, Math.min(lot.amount, parsed));
      return {
        ...lot,
        taxableConversionPortion: bounded,
      };
    });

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

      <Text style={styles.heading}>Settings</Text>
      <Text style={styles.subheading}>Inputs and plan assumptions used in Home projections</Text>
      <Text style={styles.complianceNote}>
        Educational planning inputs only. These settings are not tax, legal, or investment advice.
      </Text>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Profile</Text>
        {isDemo ? (
          <Text style={styles.sectionHelp}>You are exploring demo data. Delete it below to start with your own.</Text>
        ) : null}
        <Text style={styles.proRataLabel}>Name</Text>
        <TextInput
          style={styles.proRataInput}
          value={nameInput}
          onChangeText={setNameInput}
          onBlur={commitProfile}
          placeholder="Optional"
        />
        <Text style={styles.proRataLabel}>Date of birth (YYYY-MM-DD)</Text>
        <TextInput
          style={styles.proRataInput}
          value={dobInput}
          onChangeText={setDobInput}
          onBlur={commitProfile}
          placeholder="1980-06-15"
          keyboardType="numbers-and-punctuation"
        />
        {dobError ? <Text style={styles.errorText}>{dobError}</Text> : null}
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Tracked accounts</Text>
        <Text style={styles.sectionHelp}>
          Includes IRAs and employer plans. The earliest Roth IRA first tax year starts your 5-year clock.
        </Text>
        <View style={styles.buttonRow}>
          <Pressable style={styles.onboardingButton} onPress={() => onAddAccount('ira')}>
            <Text style={styles.onboardingButtonText}>Add IRA</Text>
          </Pressable>
          <Pressable style={styles.onboardingButton} onPress={() => onAddAccount('plan')}>
            <Text style={styles.onboardingButtonText}>Add employer plan</Text>
          </Pressable>
        </View>
        {trackedAccounts.length === 0 ? (
          <Text style={styles.sectionHelp}>No accounts yet. Add your IRAs and employer plans to get started.</Text>
        ) : null}
        {trackedAccounts.map((account) => {
          const accountTotal = lots
            .filter((lot) => resolveLotAccountId(lot, trackedAccounts, employmentPlans) === account.id)
            .reduce((sum, lot) => sum + lot.amount, 0);

          return (
            <Pressable
              key={account.id}
              style={styles.accountRow}
              onPress={() => onOpenAccount(account.id)}
            >
              <Text style={styles.accountName}>{account.name}</Text>
              <Text style={styles.accountDetail}>Type: {account.type}</Text>
              <Text style={styles.accountDetail}>Provider: {account.providerName}</Text>
              {account.employerName ? (
                <Text style={styles.accountDetail}>Employer: {account.employerName}</Text>
              ) : null}
              {account.openedLabel ? <Text style={styles.accountDetail}>{account.openedLabel}</Text> : null}
              <Text style={styles.accountDetail}>Current balance: ${accountTotal.toLocaleString()}</Text>
              <Text style={styles.accountLink}>Tap to view/edit account details</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.sectionCard}>
        <Pressable
          style={styles.proRataHeaderRow}
          onPress={() => setShowProRataInputs((value) => !value)}
        >
          <Text style={styles.sectionTitle}>Pro-rata alert inputs</Text>
          <Text style={styles.proRataChevron}>{showProRataInputs ? '▲' : '▼'}</Text>
        </Pressable>
        {!showProRataInputs ? (
          <Text style={styles.sectionHelp}>
            Collapsed while pre-tax Traditional/SEP/SIMPLE IRA balance is $0.
          </Text>
        ) : (
          <>
            <Text style={styles.sectionHelp}>
              Enter the year-end pre-tax Traditional/SEP/SIMPLE IRA balance used for pro-rata checks.
            </Text>
            <Pressable onPress={() => setShowProRataWhyThisMatters((value) => !value)}>
              <Text style={styles.helperToggleText}>
                Why this matters {showProRataWhyThisMatters ? '▲' : '▼'}
              </Text>
            </Pressable>
            {showProRataWhyThisMatters ? (
              <Text style={styles.sectionHelp}>
                Pro-rata applies broadly when pre-tax IRA balances exist on Dec 31. This is not limited
                to backdoor-only scenarios.
              </Text>
            ) : null}
            <Text style={styles.proRataLabel}>Traditional/SEP/SIMPLE IRA pre-tax balance</Text>
            <TextInput
              style={styles.proRataInput}
              value={proRataBalanceInput}
              onChangeText={updateProRataBalanceInput}
              onBlur={() => setProRataBalanceInput((value) => formatMoneyInput(value))}
              keyboardType="decimal-pad"
              placeholder="0"
            />
          </>
        )}
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Plan status</Text>
        <Text style={styles.sectionHelp}>
          Update only when real employment status changes. This directly affects projected availability.
        </Text>
        {employmentPlans.map((plan) => {
          const isCurrent = plan.status === 'current';
          const planTitle = `${plan.providerName ?? plan.employerName} • ${plan.employerName}`;
          return (
            <View key={plan.id} style={styles.planRow}>
              <View style={styles.planTextWrap}>
                <Text style={styles.planName}>{planTitle}</Text>
                <Text style={styles.planStatus}>{isCurrent ? 'Current' : 'Terminated'}</Text>
              </View>
              <Switch
                value={isCurrent}
                onValueChange={(value) => updatePlanStatus(plan.id, value)}
              />
            </View>
          );
        })}
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Conditional conversion path support</Text>
        <Text style={styles.sectionHelp}>
          Set this per employer plan. Conditional conversion scenarios on Home use these toggles.
        </Text>
        {employmentPlans.map((plan) => {
          const isAllowed = plan.allowsRolloverConversionToRoth ?? false;
          const planTitle = `${plan.providerName ?? plan.employerName} • ${plan.employerName}`;
          return (
            <View key={`conv-${plan.id}`} style={styles.planRow}>
              <View style={styles.planTextWrap}>
                <Text style={styles.planName}>{planTitle}</Text>
                <Text style={styles.planStatus}>
                  {isAllowed ? 'Rolled-in pre-tax conversion allowed' : 'Rolled-in pre-tax conversion not allowed'}
                </Text>
              </View>
              <Switch
                value={isAllowed}
                onValueChange={(value) => updatePlanConversionEligibility(plan.id, value)}
              />
            </View>
          );
        })}
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Rule of 55 plan support</Text>
        <Text style={styles.sectionHelp}>
          Confirm per active employer plan. Inactive plans stay off. Rolled-in funds are configured
          separately because plan documents and operations vary.
        </Text>
        {employmentPlans.map((plan) => {
          const isCurrent = plan.status === 'current';
          const isAllowed = isCurrent && (plan.allowsRule55Withdrawals ?? false);
          const planTitle = `${plan.providerName ?? plan.employerName} • ${plan.employerName}`;
          return (
            <View key={`rule55-${plan.id}`} style={styles.planRow}>
              <View style={styles.planTextWrap}>
                <Text style={styles.planName}>{planTitle}</Text>
                <Text style={styles.planStatus}>
                  {isCurrent
                    ? isAllowed
                      ? 'Rule of 55 allowed by plan'
                      : 'Rule of 55 not yet confirmed'
                    : 'Inactive employer plan (always off)'}
                </Text>
              </View>
              <Switch
                value={isAllowed}
                onValueChange={(value) => updateRule55Eligibility(plan.id, value)}
                disabled={!isCurrent}
              />
            </View>
          );
        })}
        {employmentPlans.map((plan) => {
          const isCurrent = plan.status === 'current';
          const canConfigureRolledIn = isCurrent && (plan.allowsRule55Withdrawals ?? false);
          const rolledInAllowed = canConfigureRolledIn && (plan.allowsRule55OnRolledInFunds ?? false);
          const planTitle = `${plan.providerName ?? plan.employerName} • ${plan.employerName}`;
          return (
            <View key={`rule55-roll-${plan.id}`} style={styles.planRow}>
              <View style={styles.planTextWrap}>
                <Text style={styles.planName}>{planTitle} (rolled-in balances)</Text>
                <Text style={styles.planStatus}>
                  {canConfigureRolledIn
                    ? rolledInAllowed
                      ? 'Rolled-in funds included for Rule of 55'
                      : 'Rolled-in funds excluded until confirmed'
                    : 'Enable Rule of 55 for this active plan first'}
                </Text>
              </View>
              <Switch
                value={rolledInAllowed}
                onValueChange={(value) => updateRule55RolledInEligibility(plan.id, value)}
                disabled={!canConfigureRolledIn}
              />
            </View>
          );
        })}
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Taxable conversion portions</Text>
        <Text style={styles.sectionHelp}>
          The part of each conversion taxed when converted. Only that part waits for the 5-year window;
          leave blank to lock the whole conversion.
        </Text>
        <Pressable onPress={() => setShowTaxableInfo((prev) => !prev)}>
          <Text style={styles.helperToggleText}>
            Why this matters {showTaxableInfo ? '▲' : '▼'}
          </Text>
        </Pressable>
        {showTaxableInfo ? (
          <Text style={styles.sectionHelp}>
            Use your tax records: Roth conversion taxable amounts are generally tracked on Form 8606
            (conversion lines) and supported by Form 1099-R taxable amount fields. Enter only the taxable
            portion of each conversion/rollover lot, not total lot balance.
          </Text>
        ) : null}
        {editableConversionLots.length === 0 ? (
          <Text style={styles.sectionHelp}>No conversion-related lots available to edit.</Text>
        ) : (
          editableConversionLots.map((lot) => (
            <View key={`tax-${lot.id}`} style={styles.taxableRow}>
              <View style={styles.planTextWrap}>
                <Text style={styles.planName}>{lot.label}</Text>
                <Text style={styles.planStatus}>
                  Lot amount: ${lot.amount.toLocaleString()} | Current taxable portion:{' '}
                  {typeof lot.taxableConversionPortion === 'number'
                    ? `$${lot.taxableConversionPortion.toLocaleString()}`
                    : 'Not set'}
                </Text>
              </View>
              <TextInput
                style={styles.taxableInput}
                value={
                  typeof lot.taxableConversionPortion === 'number'
                    ? String(lot.taxableConversionPortion)
                    : ''
                }
                onChangeText={(value) =>
                  updateLotTaxableConversionPortion(lot.id, sanitizeMoneyInput(value))
                }
                keyboardType="decimal-pad"
                placeholder="Taxable $"
              />
            </View>
          ))
        )}
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Data</Text>
        <Text style={styles.sectionHelp}>
          Everything is stored only on this device. Deleting returns you to the welcome screen.
        </Text>
        <Pressable style={styles.dangerButton} onPress={confirmReset}>
          <Text style={styles.onboardingButtonText}>Delete all data</Text>
        </Pressable>
      </View>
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
  subheading: {
    fontSize: 13,
    color: '#475569',
    marginBottom: 4,
  },
  complianceNote: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 12,
  },
  sectionCard: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 6,
  },
  sectionHelp: {
    fontSize: 12,
    color: '#475569',
    marginBottom: 8,
  },
  proRataHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  proRataChevron: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 6,
  },
  proRataLabel: {
    fontSize: 12,
    color: '#475569',
    marginBottom: 4,
  },
  proRataInput: {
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
  helperToggleText: {
    fontSize: 12,
    color: '#1d4ed8',
    fontWeight: '600',
    marginTop: 2,
    marginBottom: 8,
  },
  planRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  planTextWrap: {
    flex: 1,
    marginRight: 12,
  },
  planName: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0f172a',
  },
  planStatus: {
    fontSize: 12,
    color: '#64748b',
  },
  taxableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  taxableInput: {
    width: 110,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 12,
    color: '#0f172a',
    backgroundColor: '#ffffff',
  },
  accountRow: {
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingTop: 8,
    marginTop: 8,
  },
  accountName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 2,
  },
  accountDetail: {
    fontSize: 12,
    color: '#475569',
    marginBottom: 1,
  },
  accountLink: {
    marginTop: 4,
    fontSize: 12,
    color: '#1d4ed8',
    fontWeight: '600',
  },
  onboardingButton: {
    alignSelf: 'flex-start',
    backgroundColor: '#1d4ed8',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
  },
  dangerButton: {
    alignSelf: 'flex-start',
    backgroundColor: '#b91c1c',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  errorText: {
    fontSize: 12,
    color: '#b91c1c',
    marginBottom: 8,
  },
  onboardingButtonText: {
    fontSize: 12,
    color: '#ffffff',
    fontWeight: '600',
  },
});
