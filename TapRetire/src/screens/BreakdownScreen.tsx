import { ScrollView, StyleSheet, Text, View, Pressable } from 'react-native';
import { resolveLotAccountId, TrackedAccount } from '../domain/accounts';
import { AccessLot, EmploymentPlan } from '../domain/penaltyFree';
import { BreakdownViewModel } from './breakdownTypes';
import { formatCurrency } from '../domain/formatting';

type BreakdownScreenProps = {
  breakdown: BreakdownViewModel;
  employmentPlans: EmploymentPlan[];
  lots: AccessLot[];
  trackedAccounts: TrackedAccount[];
  onOpenAccount: (accountId: string) => void;
  onOpenSettings: () => void;
  onBack: () => void;
};

type AccountGroup = {
  account: TrackedAccount;
  total: number;
  lots: BreakdownViewModel['lots'];
};

function buildAccountGroups(
  breakdownLots: BreakdownViewModel['lots'],
  trackedAccounts: TrackedAccount[],
  employmentPlans: EmploymentPlan[],
): AccountGroup[] {
  const groupedById = breakdownLots.reduce<Record<string, AccountGroup>>((acc, lot) => {
    const accountId = resolveLotAccountId(lot, trackedAccounts, employmentPlans);
    if (!accountId) {
      return acc;
    }

    const account = trackedAccounts.find((candidate) => candidate.id === accountId);
    if (!account) {
      return acc;
    }

    if (!acc[accountId]) {
      acc[accountId] = { account, total: 0, lots: [] };
    }
    acc[accountId].total += lot.amount;
    acc[accountId].lots.push(lot);
    return acc;
  }, {});

  const sortedByBalance = trackedAccounts.map((account) => {
    const existing = groupedById[account.id];
    return {
      account,
      total: existing?.total ?? 0,
      lots: existing?.lots ?? [],
    };
  });

  return sortedByBalance.sort((a, b) => b.total - a.total);
}

export function BreakdownScreen({
  breakdown,
  employmentPlans,
  lots,
  trackedAccounts,
  onOpenAccount,
  onOpenSettings,
  onBack,
}: BreakdownScreenProps) {
  const accountGroups = buildAccountGroups(breakdown.lots, trackedAccounts, employmentPlans);
  const hasEmploymentLinkedLots = breakdown.lots.some(
    (lot) =>
      Boolean(lot.employmentPlanId) ||
      lot.source.toLowerCase().includes('401k') ||
      lot.label.toLowerCase().includes('401k'),
  );
  const currentCount = employmentPlans.filter((plan) => plan.status === 'current').length;
  const terminatedCount = employmentPlans.length - currentCount;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      <Pressable onPress={onBack} style={styles.backButton}>
        <Text style={styles.backButtonText}>← Back</Text>
      </Pressable>

      <Text style={styles.heading}>{breakdown.title}</Text>
      <Text style={styles.amount}>{formatCurrency(breakdown.amount)}</Text>
      {breakdown.subtitle ? <Text style={styles.subtitle}>{breakdown.subtitle}</Text> : null}

      {hasEmploymentLinkedLots ? (
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Employment status triggers</Text>
          <Text style={styles.sectionHelp}>
            Current: {currentCount} | Terminated: {terminatedCount}
          </Text>
          <Text style={styles.sectionHelp}>
            To avoid accidental changes, update employment status in Settings.
          </Text>
          <Pressable style={styles.settingsButton} onPress={onOpenSettings}>
            <Text style={styles.settingsButtonText}>Open Settings</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Breakdown by account</Text>
        <Text style={styles.sectionHelp}>Tap an account to view or edit lot-level details.</Text>
        {accountGroups.length === 0 ? (
          <Text style={styles.emptyText}>No lots in this bucket.</Text>
        ) : (
          accountGroups.map((group) => {
            const globalAccountTotal = lots
              .filter(
                (lot) => resolveLotAccountId(lot, trackedAccounts, employmentPlans) === group.account.id,
              )
              .reduce((sum, lot) => sum + lot.amount, 0);

            return (
              <Pressable
                key={group.account.id}
                style={styles.accountGroup}
                onPress={() => onOpenAccount(group.account.id)}
              >
                <Text style={styles.accountTitle}>
                  {group.account.name}: {formatCurrency(group.total)}
                </Text>
                <Text style={styles.accountMeta}>
                  Type: {group.account.type} • Provider: {group.account.providerName}
                  {group.account.employerName ? ` • Employer: ${group.account.employerName}` : ''}
                </Text>
                <Text style={styles.accountMeta}>
                  Account total across app: {formatCurrency(globalAccountTotal)}
                </Text>
                {group.lots.length === 0 ? (
                  <Text style={styles.lotItem}>• No lots in this breakdown bucket.</Text>
                ) : (
                  group.lots.map((lot) => (
                    <Text key={lot.id} style={styles.lotItem}>
                      • {lot.source}: {formatCurrency(lot.amount)}
                    </Text>
                  ))
                )}
                <Text style={styles.linkHint}>View account details →</Text>
              </Pressable>
            );
          })
        )}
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
  amount: {
    fontSize: 28,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 13,
    color: '#475569',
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
  settingsButton: {
    alignSelf: 'flex-start',
    backgroundColor: '#1d4ed8',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  settingsButtonText: {
    fontSize: 12,
    color: '#ffffff',
    fontWeight: '600',
  },
  emptyText: {
    fontSize: 12,
    color: '#64748b',
  },
  accountGroup: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    padding: 10,
    marginBottom: 10,
  },
  accountTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 4,
  },
  accountMeta: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 2,
  },
  lotItem: {
    fontSize: 12,
    color: '#475569',
    marginBottom: 2,
  },
  linkHint: {
    marginTop: 4,
    fontSize: 12,
    color: '#1d4ed8',
    fontWeight: '600',
  },
});
