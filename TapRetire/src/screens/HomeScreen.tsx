import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { AvailabilityCard } from '../components/AvailabilityCard';
import { ConversionPlanner } from '../components/ConversionPlanner';
import { sampleCsv } from '../domain/sampleCsv';
import { importLotsFromCsv } from '../domain/csvImport';
import {
  AccessLot,
  assessRothIraEarningsExposure,
  assessRule55Eligibility,
  buildPenaltyFreeSnapshot,
  calculatePenaltyFreeForDate,
  calculate59_5Date,
  EmploymentPlan,
  calculateConversionUnlocks,
  calculateEarlyConversionAccess,
  getLockedConversionAmount,
  RetirementProfile,
  RothIraAccount,
} from '../domain/penaltyFree';
import { TaxInputs } from '../domain/federalTax';
import { evaluateProRataAlert, ProRataInput } from '../domain/proRataAlert';
import { BreakdownViewModel } from './breakdownTypes';
import { formatCurrency, formatDate } from '../domain/formatting';

type RowFilter = 'all' | 'mapped' | 'skipped' | 'warning';

const HOME_PREFS_KEY = 'tapretire.home.preferences.v1';

type HomePreferences = {
  useImportedLots: boolean;
  rowFilter: RowFilter;
  dismissedProRataAlertYear?: number;
};

type HomeScreenProps = {
  profile: RetirementProfile;
  rothIraAccounts: RothIraAccount[];
  dataGaps: string[];
  isDemo: boolean;
  employmentPlans: EmploymentPlan[];
  lots: AccessLot[];
  proRataInput: ProRataInput;
  taxInputs?: TaxInputs;
  onTaxInputsChange: (inputs: TaxInputs) => void;
  onOpenBreakdown: (breakdown: BreakdownViewModel) => void;
  onOpenSettings: () => void;
};

function calculateMonthsUntil(fromDate: Date, toDate: Date): number {
  const msPerMonth = 1000 * 60 * 60 * 24 * 30.4375;
  return (toDate.getTime() - fromDate.getTime()) / msPerMonth;
}

function calculateYearsUntil(fromDate: Date, toDate: Date): number {
  const msPerYear = 1000 * 60 * 60 * 24 * 365.25;
  return (toDate.getTime() - fromDate.getTime()) / msPerYear;
}

function getRule55PlanningTier(asOfDate: Date, age55Date: Date): number {
  if (asOfDate.getTime() >= age55Date.getTime()) {
    return 5;
  }

  const yearsUntil = calculateYearsUntil(asOfDate, age55Date);
  if (yearsUntil > 5) {
    return 0;
  }
  if (yearsUntil > 4) {
    return 1;
  }
  if (yearsUntil > 3) {
    return 2;
  }
  if (yearsUntil > 2) {
    return 3;
  }
  if (yearsUntil > 1) {
    return 4;
  }
  return 5;
}

function getRule55PlanningColors(tier: number): {
  backgroundColor: string;
  borderColor: string;
  titleColor: string;
  amountColor: string;
  textColor: string;
} {
  const tones = [
    {
      backgroundColor: '#f8fafc',
      borderColor: '#e2e8f0',
      titleColor: '#475569',
      amountColor: '#334155',
      textColor: '#64748b',
    },
    {
      backgroundColor: '#f0fdf4',
      borderColor: '#bbf7d0',
      titleColor: '#166534',
      amountColor: '#166534',
      textColor: '#166534',
    },
    {
      backgroundColor: '#dcfce7',
      borderColor: '#86efac',
      titleColor: '#166534',
      amountColor: '#166534',
      textColor: '#166534',
    },
    {
      backgroundColor: '#bbf7d0',
      borderColor: '#4ade80',
      titleColor: '#14532d',
      amountColor: '#14532d',
      textColor: '#14532d',
    },
    {
      backgroundColor: '#86efac',
      borderColor: '#22c55e',
      titleColor: '#14532d',
      amountColor: '#14532d',
      textColor: '#14532d',
    },
    {
      backgroundColor: '#4ade80',
      borderColor: '#16a34a',
      titleColor: '#14532d',
      amountColor: '#14532d',
      textColor: '#14532d',
    },
  ];

  return tones[Math.max(0, Math.min(5, tier))];
}

function isLikelyRolledInEmployerLot(source: string, label: string): boolean {
  const normalizedSource = source.toLowerCase();
  const normalizedLabel = label.toLowerCase();
  return normalizedSource.includes('rollover') || normalizedLabel.includes('rollover');
}

export function HomeScreen({
  profile,
  rothIraAccounts,
  dataGaps,
  isDemo,
  employmentPlans,
  lots,
  proRataInput,
  taxInputs,
  onTaxInputsChange,
  onOpenBreakdown,
  onOpenSettings,
}: HomeScreenProps) {
  const [isProRataModuleExpanded, setIsProRataModuleExpanded] = useState(
    proRataInput.traditionalIraPretaxBalance > 0,
  );
  const [showProRataWhyThisMatters, setShowProRataWhyThisMatters] = useState(false);
  const [showRule55WhyThisMatters, setShowRule55WhyThisMatters] = useState(false);
  const [showRothMaturityDetails, setShowRothMaturityDetails] = useState(false);
  const [showRule55StatusDetails, setShowRule55StatusDetails] = useState(false);
  const [showDataGapsDetails, setShowDataGapsDetails] = useState(false);
  const [useImportedLots, setUseImportedLots] = useState(false);
  const [rowFilter, setRowFilter] = useState<RowFilter>('all');
  const [dismissedProRataAlertYear, setDismissedProRataAlertYear] = useState<number | null>(null);
  // The CSV preview parses the demo spreadsheet, so it is only offered with demo data.
  const importResult = importLotsFromCsv(sampleCsv, profile);
  const effectiveLots = isDemo && useImportedLots ? importResult.lots : lots;
  const currentEmploymentPlanIds = new Set(
    employmentPlans.filter((plan) => plan.status === 'current').map((plan) => plan.id),
  );
  const projectionLots = effectiveLots.filter(
    (lot) => !lot.employmentPlanId || !currentEmploymentPlanIds.has(lot.employmentPlanId),
  );
  const excludedCurrentEmploymentAmount = effectiveLots
    .filter((lot) => lot.employmentPlanId && currentEmploymentPlanIds.has(lot.employmentPlanId))
    .reduce((sum, lot) => sum + lot.amount, 0);
  const asOfDate = new Date();
  const snapshot = buildPenaltyFreeSnapshot(profile, projectionLots, asOfDate, {
    includeContingent: false,
  });
  const rule55 = assessRule55Eligibility(profile, employmentPlans, asOfDate);
  const rothIraEarningsExposure = assessRothIraEarningsExposure(
    profile,
    effectiveLots,
    rothIraAccounts,
    asOfDate,
  );
  const proRataAlert = evaluateProRataAlert(
    proRataInput,
    asOfDate,
  );
  const currentTaxYear = asOfDate.getFullYear();
  const showProRataAlert =
    proRataAlert.isTriggered && dismissedProRataAlertYear !== currentTaxYear;
  const age59Date = calculate59_5Date(profile.dateOfBirth);
  const nowDateSnapshot = calculatePenaltyFreeForDate(projectionLots, asOfDate, {
    includeContingent: false,
    age59_5Date: age59Date,
  });
  const nextYearDate = new Date(asOfDate.getFullYear() + 1, asOfDate.getMonth(), asOfDate.getDate());
  const nextYearDateSnapshot = calculatePenaltyFreeForDate(projectionLots, nextYearDate, {
    includeContingent: false,
    age59_5Date: age59Date,
  });
  const age59DateSnapshot = calculatePenaltyFreeForDate(projectionLots, age59Date, {
    includeContingent: false,
    age59_5Date: age59Date,
  });
  const earlyConversionAccess = calculateEarlyConversionAccess(
    projectionLots.filter((lot) => !lot.isContingent),
    asOfDate,
    age59Date,
  );
  const conversionUnlocks = calculateConversionUnlocks(
    projectionLots.filter((lot) => !lot.isContingent),
    age59Date,
  );

  const formatted59Date = formatDate(snapshot.dateAt59_5);
  const additionalInOneYear = Math.max(snapshot.availableNextYear - snapshot.availableNow, 0);
  const unlockedNowIds = new Set(nowDateSnapshot.unlockedLots.map((lot) => lot.id));
  const additionalInOneYearLots = nextYearDateSnapshot.unlockedLots.filter(
    (lot) => !unlockedNowIds.has(lot.id),
  );
  const employmentPlanById = employmentPlans.reduce<Record<string, EmploymentPlan>>((acc, plan) => {
    acc[plan.id] = plan;
    return acc;
  }, {});
  const resolvePlanForLot = (lot: (typeof effectiveLots)[number]): EmploymentPlan | undefined => {
    if (lot.employmentPlanId) {
      return employmentPlanById[lot.employmentPlanId];
    }

    const lotLabel = lot.label.toLowerCase();
    return employmentPlans.find((plan) => {
      const employerNameMatch = lotLabel.includes(plan.employerName.toLowerCase());
      const providerNameMatch = lotLabel.includes((plan.providerName ?? '').toLowerCase());
      return employerNameMatch || providerNameMatch;
    });
  };
  const rolledInPretaxLots = effectiveLots.filter(
    (lot) =>
      !lot.isContingent &&
      lot.source === 'Pre-tax 401k' &&
      lot.availableOn.getTime() > asOfDate.getTime(),
  );
  const conditionalEligibleRolloverLots = rolledInPretaxLots.filter((lot) => {
    const plan = resolvePlanForLot(lot);
    return (plan?.allowsRolloverConversionToRoth ?? false) === true;
  });
  const conditionalRothConversionAmount = conditionalEligibleRolloverLots.reduce(
    (sum, lot) => sum + lot.amount,
    0,
  );
  const conditionalEligibleRolloverCount = conditionalEligibleRolloverLots.length;
  const showConditionalRothConversion = conditionalRothConversionAmount > 0;
  const scheduledBackdoorUnlocks = effectiveLots
    .filter(
      (lot) =>
        !lot.isContingent &&
        Boolean(lot.convertedOn) &&
        lot.availableOn.getTime() > asOfDate.getTime(),
    )
    .sort((first, second) => first.availableOn.getTime() - second.availableOn.getTime());
  const currentRule55EligiblePlanIds = new Set(
    rule55.currentPlans
      .filter((plan) => plan.allowsRule55Withdrawals === true)
      .map((plan) => plan.id),
  );
  const rule55PotentialLots = effectiveLots.filter(
    (lot) => {
      if (lot.isContingent || !lot.employmentPlanId) {
        return false;
      }

      if (!currentRule55EligiblePlanIds.has(lot.employmentPlanId)) {
        return false;
      }

      const plan = employmentPlanById[lot.employmentPlanId];
      if (!plan) {
        return false;
      }

      const isRolledIn = isLikelyRolledInEmployerLot(lot.source, lot.label);
      if (isRolledIn) {
        return plan.allowsRule55OnRolledInFunds === true;
      }

      return true;
    },
  );
  const rule55PotentialAmount = rule55PotentialLots.reduce((sum, lot) => sum + lot.amount, 0);
  const formattedRule55Date = formatDate(rule55.qualifyingSeparationFrom);
  const rule55PlanningTier = getRule55PlanningTier(asOfDate, rule55.qualifyingSeparationFrom);
  const rule55PlanningColors = getRule55PlanningColors(rule55PlanningTier);
  const rule55Tone = rule55PlanningTier >= 4 ? 'nearTerm' : rule55PlanningTier >= 1 ? 'future' : 'distantFuture';
  const rule55ToneIntensity = Math.max(0, Math.min(1, rule55PlanningTier / 5));
  const currentRule55EnabledCount = rule55.currentPlans.filter(
    (plan) => plan.allowsRule55Withdrawals === true,
  ).length;
  const currentPlanNonContingentLots = effectiveLots.filter(
    (lot) =>
      !lot.isContingent &&
      Boolean(lot.employmentPlanId) &&
      currentEmploymentPlanIds.has(lot.employmentPlanId as string),
  );
  const rule55ConfirmedPlanLots = currentPlanNonContingentLots.filter((lot) => {
    const plan = lot.employmentPlanId ? employmentPlanById[lot.employmentPlanId] : undefined;
    return (plan?.allowsRule55Withdrawals ?? false) === true;
  });
  const rule55RolledInExcludedLots = rule55ConfirmedPlanLots.filter((lot) => {
    const plan = lot.employmentPlanId ? employmentPlanById[lot.employmentPlanId] : undefined;
    const isRolledIn = isLikelyRolledInEmployerLot(lot.source, lot.label);
    return isRolledIn && (plan?.allowsRule55OnRolledInFunds ?? false) !== true;
  });
  const rule55ZeroReasons: string[] = [];
  if (rule55PotentialAmount === 0) {
    if (currentRule55EnabledCount === 0) {
      rule55ZeroReasons.push('No active employer plans are marked as Rule-of-55 eligible in Settings.');
    }
    if (currentRule55EnabledCount > 0 && rule55ConfirmedPlanLots.length === 0) {
      rule55ZeroReasons.push('No balances are currently mapped to the Rule-of-55-confirmed active plans.');
    }
    if (rule55RolledInExcludedLots.length > 0) {
      rule55ZeroReasons.push(
        `${rule55RolledInExcludedLots.length} rolled-in lot${rule55RolledInExcludedLots.length === 1 ? '' : 's'} excluded because "rolled-in balances" is off.`,
      );
    }
  }
  const mappedCount = importResult.rowMappings.filter((mapping) => mapping.status === 'mapped').length;
  const skippedCount = importResult.rowMappings.filter((mapping) => mapping.status === 'skipped').length;
  const warningCount = importResult.rowMappings.filter((mapping) => mapping.status === 'warning').length;
  const importedLotsWithPlanId = importResult.lots.filter((lot) => Boolean(lot.employmentPlanId)).length;
  const imported401kLots = importResult.lots.filter((lot) => lot.source.toLowerCase().includes('401k'));
  const imported401kLotsWithPlanId = imported401kLots.filter((lot) => Boolean(lot.employmentPlanId)).length;
  const importedPlanLinkSummary = employmentPlans
    .map((plan) => {
      const linkedCount = importResult.lots.filter((lot) => lot.employmentPlanId === plan.id).length;
      return `${plan.providerName ?? plan.employerName} • ${plan.employerName}: ${linkedCount}`;
    })
    .join(' | ');
  const filteredMappings =
    rowFilter === 'all'
      ? importResult.rowMappings
      : importResult.rowMappings.filter((mapping) => mapping.status === rowFilter);
  const filterLabels: Record<RowFilter, string> = {
    all: `all (${importResult.rowMappings.length})`,
    mapped: `mapped (${mappedCount})`,
    skipped: `skipped (${skippedCount})`,
    warning: `warning (${warningCount})`,
  };
  const getFilterChipStyle = (value: RowFilter) => {
    if (value === 'mapped') {
      return styles.filterChipMapped;
    }
    if (value === 'skipped') {
      return styles.filterChipSkipped;
    }
    if (value === 'warning') {
      return styles.filterChipWarning;
    }
    return styles.filterChipAll;
  };
  const getFilterChipTextStyle = (value: RowFilter) => {
    if (value === 'mapped') {
      return styles.filterChipTextMapped;
    }
    if (value === 'skipped') {
      return styles.filterChipTextSkipped;
    }
    if (value === 'warning') {
      return styles.filterChipTextWarning;
    }
    return styles.filterChipTextAll;
  };

  useEffect(() => {
    if (proRataInput.traditionalIraPretaxBalance > 0) {
      setIsProRataModuleExpanded(true);
    }
  }, [proRataInput.traditionalIraPretaxBalance]);

  useEffect(() => {
    async function loadPreferences() {
      const raw = await AsyncStorage.getItem(HOME_PREFS_KEY);
      if (!raw) {
        return;
      }

      const parsed = JSON.parse(raw) as Partial<HomePreferences>;
      if (typeof parsed.useImportedLots === 'boolean') {
        setUseImportedLots(parsed.useImportedLots);
      }
      if (typeof parsed.dismissedProRataAlertYear === 'number') {
        setDismissedProRataAlertYear(parsed.dismissedProRataAlertYear);
      }
      if (
        parsed.rowFilter === 'all' ||
        parsed.rowFilter === 'mapped' ||
        parsed.rowFilter === 'skipped' ||
        parsed.rowFilter === 'warning'
      ) {
        setRowFilter(parsed.rowFilter);
      }
    }

    loadPreferences();
  }, []);

  useEffect(() => {
    const preferences: HomePreferences = {
      useImportedLots,
      rowFilter,
      dismissedProRataAlertYear: dismissedProRataAlertYear ?? undefined,
    };

    AsyncStorage.setItem(HOME_PREFS_KEY, JSON.stringify(preferences));
  }, [
    useImportedLots,
    rowFilter,
    dismissedProRataAlertYear,
  ]);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      <Text style={styles.heading}>TapRetire</Text>
      <Text style={styles.subheading}>
        {isDemo
          ? 'Demo data: penalty-free retirement access snapshot'
          : `${profile.displayName ? `${profile.displayName}'s p` : 'P'}enalty-free retirement access snapshot`}
      </Text>
      <Text style={styles.complianceNote}>
        Planning tool only. TapRetire provides educational estimates and is not tax, legal, or investment advice.
      </Text>
      {lots.length === 0 ? (
        <View style={styles.infoCard}>
          <Text style={styles.gapHeading}>Add your accounts</Text>
          <Text style={styles.gapItem}>
            Add your IRAs and employer plans, then enter contributions, conversions and balances for each.
          </Text>
          <Pressable onPress={onOpenSettings} style={styles.settingsInlineButton}>
            <Text style={styles.settingsInlineButtonText}>Add accounts in Settings</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.proRataInputCard}>
        <Pressable style={styles.proRataHeaderRow} onPress={() => setIsProRataModuleExpanded((value) => !value)}>
          <Text style={styles.proRataInputTitle}>Pro-rata alert inputs</Text>
          <Text style={styles.proRataChevron}>{isProRataModuleExpanded ? '▲' : '▼'}</Text>
        </Pressable>
        {!isProRataModuleExpanded ? (
          <Text style={styles.proRataInputHelper}>
            Collapsed while Traditional/SEP/SIMPLE IRA pre-tax balance is $0.
          </Text>
        ) : (
          <>
          <Pressable onPress={() => setShowProRataWhyThisMatters((value) => !value)}>
            <Text style={styles.helperToggleText}>
              Why this matters {showProRataWhyThisMatters ? '▲' : '▼'}
            </Text>
          </Pressable>
          {showProRataWhyThisMatters ? (
            <Text style={styles.proRataInfoText}>
              Pro-rata checks are based on your year-end pre-tax Traditional/SEP/SIMPLE IRA balance.
              Enter and manage this value in Settings.
            </Text>
          ) : null}
          <Text style={styles.proRataInputLabel}>
            Current Traditional/SEP/SIMPLE IRA pre-tax balance: {formatCurrency(proRataInput.traditionalIraPretaxBalance)}
          </Text>
          <Pressable onPress={onOpenSettings} style={styles.settingsInlineButton}>
            <Text style={styles.settingsInlineButtonText}>Edit in Settings</Text>
          </Pressable>
          </>
        )}
      </View>

      {showProRataAlert ? (
        <View style={[styles.alertCard, proRataAlert.isHighUrgency ? styles.alertCardHigh : null]}>
          <Text style={styles.alertTitle}>{proRataAlert.title}</Text>
          <Text style={styles.alertMessage}>{proRataAlert.message}</Text>
          {proRataAlert.actions.map((action) => (
            <Text key={action} style={styles.alertAction}>
              • {action}
            </Text>
          ))}
          <Text style={styles.alertDisclaimer}>{proRataAlert.disclaimer}</Text>
          <Pressable
            style={styles.alertButton}
            onPress={() => setDismissedProRataAlertYear(currentTaxYear)}
          >
            <Text style={styles.alertButtonText}>Mark handled for {currentTaxYear}</Text>
          </Pressable>
        </View>
      ) : null}

      {isDemo ? (
      <View style={styles.importCard}>
        <Text style={styles.importTitle}>CSV import preview</Text>
        <Text style={styles.importItem}>Parsed rows: {importResult.parsedRows}</Text>
        <Text style={styles.importItem}>Mapped lots: {importResult.lots.length}</Text>
        <Text style={styles.importItem}>Skipped rows: {importResult.skippedRows}</Text>
        {importResult.warnings.slice(0, 2).map((warning) => (
          <Text key={warning} style={styles.importWarning}>
            • {warning}
          </Text>
        ))}
        <View style={styles.toggleRow}>
          <Text style={styles.toggleLabel}>Use imported lots for snapshot</Text>
          <Switch value={useImportedLots} onValueChange={setUseImportedLots} />
        </View>
        {useImportedLots ? (
          <View>
            <Text style={styles.importItem}>
              Plan-linked imported lots: {importedLotsWithPlanId}/{importResult.lots.length}
            </Text>
            <Text style={styles.importItem}>
              Plan-linked imported 401k lots: {imported401kLotsWithPlanId}/{imported401kLots.length}
            </Text>
            <Text style={styles.importItem}>Per-plan links: {importedPlanLinkSummary}</Text>
          </View>
        ) : null}

        <Text style={styles.importTitle}>Row mapping report (first 8)</Text>
        <View style={styles.filterRow}>
          {['all', 'mapped', 'skipped', 'warning'].map((value) => (
            <Pressable
              key={value}
              onPress={() => setRowFilter(value as RowFilter)}
              style={[
                styles.filterChip,
                getFilterChipStyle(value as RowFilter),
                rowFilter === value ? styles.filterChipActive : null,
              ]}
            >
              <Text
                style={[
                  styles.filterChipText,
                  getFilterChipTextStyle(value as RowFilter),
                  rowFilter === value ? styles.filterChipTextActive : null,
                ]}
              >
                {filterLabels[value as RowFilter]}
              </Text>
            </Pressable>
          ))}
        </View>
        {filteredMappings.slice(0, 8).map((mapping) => (
          <Text key={`${mapping.rowNumber}-${mapping.lotId ?? 'none'}`} style={styles.mappingItem}>
            #{mapping.rowNumber} [{mapping.status.toUpperCase()}] {mapping.account || '—'} /{' '}
            {mapping.transactionType || '—'} / ${mapping.amount.toLocaleString()} — {mapping.reason}
          </Text>
        ))}
      </View>
      ) : null}

      <View style={styles.unvestedCard}>
        <Text style={styles.unvestedTitle}>Excluded from projections</Text>
        <Text style={styles.unvestedText}>
          Unvested/employer-contingent amounts are excluded from all availability projections by default.
        </Text>
        <Text style={styles.unvestedAmount}>
          {formatCurrency(snapshot.excludedContingentAmount)} currently excluded
        </Text>
        {excludedCurrentEmploymentAmount > 0 ? (
          <View>
            <Text style={styles.unvestedAmount}>
              {formatCurrency(excludedCurrentEmploymentAmount)} excluded while tied to
              current-employment plans (recalculates if employment status changes)
            </Text>
            <Pressable onPress={onOpenSettings} style={styles.settingsInlineButton}>
              <Text style={styles.settingsInlineButtonText}>Manage in Settings</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      <Pressable
        onPress={() =>
          onOpenBreakdown({
            title: 'Available today',
            amount: snapshot.availableNow,
            subtitle: 'Penalty-free lots available as of today (current-employment plans excluded).',
            lots: nowDateSnapshot.unlockedLots,
          })
        }
      >
        <AvailabilityCard title="Available today" amount={snapshot.availableNow} tone="availableNow" />
      </Pressable>
      {earlyConversionAccess.heldBackAmount > 0 ? (
        <Text style={styles.cardNote}>
          +{formatCurrency(earlyConversionAccess.heldBackAmount)} of conversions is reachable now for a{' '}
          {formatCurrency(earlyConversionAccess.penalty)} penalty (10% of{' '}
          {formatCurrency(earlyConversionAccess.taxedAmountInWay)} taxed at conversion, which comes out first).
          {earlyConversionAccess.penaltyFreeOn
            ? ` Penalty-free from ${formatDate(earlyConversionAccess.penaltyFreeOn)}.`
            : ''}
        </Text>
      ) : null}
      {additionalInOneYear > 0 ? (
        <Pressable
          onPress={() =>
            onOpenBreakdown({
              title: 'Additional available in 1 year',
              amount: additionalInOneYear,
              subtitle: 'Newly unlocked within the next 12 months (excluding lots already available today).',
              lots: additionalInOneYearLots,
            })
          }
        >
          <AvailabilityCard
            title="Additional available in 1 year"
            amount={additionalInOneYear}
            tone="nearTerm"
            toneIntensity={0.1}
          />
        </Pressable>
      ) : null}
      <Pressable
        onPress={() =>
          onOpenBreakdown({
            title: `Available by age 59.5 (${formatted59Date})`,
            amount: snapshot.availableAt59_5,
            subtitle: 'Penalty-free lots unlocked by age 59.5 date.',
            lots: age59DateSnapshot.unlockedLots,
          })
        }
      >
        <AvailabilityCard
          title={`Available by age 59.5 (${formatted59Date})`}
          amount={snapshot.availableAt59_5}
          tone="distantFuture"
        />
      </Pressable>
      <Text style={styles.cardNote}>
        Excludes unvested/employer-contingent amounts.
      </Text>

      {scheduledBackdoorUnlocks.length > 0 ? (
        <View style={styles.autoUnlockCard}>
          <Text style={styles.autoUnlockTitle}>Conversion 5-year windows</Text>
          <Text style={styles.autoUnlockText}>
            Conversions come out oldest year first, and the part taxed at conversion comes out first within
            a year. A year with a taxed part locks that year and later years until its window ends.
            Unlocked conversions are already counted in Available today.
          </Text>
          {scheduledBackdoorUnlocks.map((lot) => {
            const unlock = conversionUnlocks[lot.id];
            const unlockOn = unlock?.unlockOn ?? lot.availableOn;
            const isLocked = unlockOn.getTime() > asOfDate.getTime();
            const lockedAmount = isLocked ? lot.amount : 0;
            const monthsUntil = calculateMonthsUntil(asOfDate, unlockOn);
            const isNearTerm = isLocked && monthsUntil <= 12;
            const toneIntensity = isNearTerm
              ? Math.max(0, Math.min(1, (12 - Math.max(monthsUntil, 1)) / 11))
              : 0;
            const roundedMonths = Math.max(1, Math.round(monthsUntil));
            const unlockDateLabel = formatDate(unlockOn);
            const windowEndLabel = formatDate(lot.availableOn);
            const ownYear = lot.convertedOn?.getFullYear();
            const lockReason =
              unlock?.blockingYear === ownYear
                ? `${formatCurrency(getLockedConversionAmount(lot))} taxed at conversion`
                : `${unlock?.blockingYear} conversions include a taxed part, which comes out first`;
            const subtitle = !isLocked
              ? `Available now ($0 taxed in its year). Window ends ${windowEndLabel}.`
              : isNearTerm
                ? `Locked until ${unlockDateLabel} (about ${roundedMonths} month${roundedMonths === 1 ? '' : 's'}): ${lockReason}.`
                : `Locked until ${unlockDateLabel}: ${lockReason}.`;

            return (
            <Pressable
              key={lot.id}
              onPress={() =>
                onOpenBreakdown({
                  title: lot.label,
                  amount: lot.amount,
                  subtitle: subtitle,
                  lots: [lot],
                })
              }
            >
              <AvailabilityCard
                title={lot.label}
                amount={lockedAmount}
                tone={isNearTerm ? 'nearTerm' : 'future'}
                toneIntensity={toneIntensity}
                subtitle={subtitle}
              />
            </Pressable>
            );
          })}
        </View>
      ) : null}

      {showConditionalRothConversion ? (
        <View style={styles.conditionalActionCard}>
          <Pressable
            onPress={() =>
              onOpenBreakdown({
                title: 'Conditional availability (action available now)',
                amount: conditionalRothConversionAmount,
                subtitle:
                  'Pre-tax money the plan lets you convert to Roth. A conversion is taxed as income that year and starts its own 5-year clock.',
                lots: conditionalEligibleRolloverLots,
              })
            }
          >
            <AvailabilityCard
              title="Conditional availability (action available now)"
              amount={conditionalRothConversionAmount}
              tone="future"
              subtitle="Pre-tax money you could convert to Roth, all or part"
            />
          </Pressable>
          <ConversionPlanner
            maxAmount={conditionalRothConversionAmount}
            lots={projectionLots}
            asOfDate={asOfDate}
            age59_5Date={age59Date}
            taxInputs={taxInputs}
            onTaxInputsChange={onTaxInputsChange}
          />
          <Text style={styles.conditionalActionText}>
            Source lots included: {conditionalEligibleRolloverCount}. Assumes the plan allows this money to be
            converted.
          </Text>
        </View>
      ) : null}

      {rule55.currentPlans.length > 0 ? (
        <Pressable
          onPress={() =>
            onOpenBreakdown({
              title: 'Conditional Rule of 55 scenario (wait-state)',
              amount: rule55PotentialAmount,
              subtitle:
                'Source lots from current employer plans explicitly confirmed as Rule-of-55 eligible in Settings. Rolled-in lots are included only when separately confirmed in Settings.',
              lots: rule55PotentialLots,
            })
          }
        >
          <View
            style={[
              styles.conditionalPassiveCard,
              {
                backgroundColor: rule55PlanningColors.backgroundColor,
                borderColor: rule55PlanningColors.borderColor,
              },
            ]}
          >
            <AvailabilityCard
              title="Conditional Rule of 55 scenario (wait-state)"
              amount={rule55PotentialAmount}
              tone={rule55Tone}
              toneIntensity={rule55ToneIntensity}
              subtitle="Potentially penalty-free under Rule of 55 after eligible separation"
            />
            <Text style={[styles.conditionalPassiveText, { color: rule55PlanningColors.textColor }]}> 
              Planning signal: {rule55PlanningTier}/5
              {rule55PlanningTier === 0 ? ' (more than 5 years away)' : ' (within 5-year planning window)'}.
            </Text>
            <Text style={[styles.conditionalPassiveText, { color: rule55PlanningColors.textColor }]}> 
              Applies only if you leave that employer on or after {formattedRule55Date} (the start of the
              year you turn 55), and only to money left in that employer&apos;s plan.
            </Text>
            <Text style={[styles.conditionalPassiveText, { color: rule55PlanningColors.textColor }]}> 
              Pre-tax distributions are still generally taxable as ordinary income.
            </Text>
            {rule55PotentialAmount === 0
              ? rule55ZeroReasons.map((reason) => (
                  <Text
                    key={reason}
                    style={[styles.conditionalPassiveReason, { color: rule55PlanningColors.textColor }]}
                  >
                    • {reason}
                  </Text>
                ))
              : null}
          </View>
        </Pressable>
      ) : null}

      {rule55.currentPlans.length > 0 ? (
        <View style={styles.rule55InfoCard}>
          <Text style={styles.rule55InfoTitle}>Rule of 55 info</Text>
          <Pressable onPress={() => setShowRule55WhyThisMatters((value) => !value)}>
            <Text style={styles.helperToggleText}>
              Why this matters {showRule55WhyThisMatters ? '▲' : '▼'}
            </Text>
          </Pressable>
          {showRule55WhyThisMatters ? (
            <>
              <Text style={styles.rule55InfoText}>
                Rule of 55 applies to employer plans (for example 401k), not IRAs. Plan support must be
                confirmed per active employer plan in Settings.
              </Text>
              <Text style={styles.rule55InfoText}>
                With multiple active employer plans, IRS treatment is generally plan-specific: separation from
                one employer may unlock only that employer plan, while a still-active employer plan typically
                remains ineligible until separation from that employer.
              </Text>
              <Text style={styles.rule55InfoText}>
                Rolled-in balances may be treated differently by plan document and recordkeeper operations,
                so TapRetire uses a separate per-plan rolled-in Rule 55 confirmation toggle in Settings.
              </Text>
              <Text style={styles.rule55InfoText}>
                Planning guidance only — coordinate with a qualified tax/financial professional before acting.
              </Text>
              <Text style={styles.rule55InfoChecklistTitle}>Plan-admin checklist</Text>
              <Text style={styles.rule55InfoText}>• Does this plan allow Rule-of-55 distributions after separation?</Text>
              <Text style={styles.rule55InfoText}>
                • If I roll in old 401k money, is that rolled-in source also eligible under Rule of 55?
              </Text>
              <Text style={styles.rule55InfoText}>
                • Are there source-by-source restrictions (employee deferrals, match, rollover, Roth sources)?
              </Text>
              <Text style={styles.rule55InfoText}>
                • Can distributions be taken immediately after separation, and are there plan-level delays?
              </Text>
              <Text style={styles.rule55InfoText}>
                • How is Form 1099-R coded for Rule-of-55 exceptions from this specific plan?
              </Text>
            </>
          ) : null}
          <Text style={styles.rule55InfoText}>
            Active plans confirmed as Rule-of-55 eligible: {currentRule55EnabledCount}
          </Text>
        </View>
      ) : null}

      <View style={styles.infoCard}>
        <Text style={styles.gapHeading}>Roth IRA 5-year clock</Text>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Clock met on</Text>
          <Text style={styles.summaryValue}>
            {rothIraEarningsExposure.qualifiedClockDate
              ? formatDate(rothIraEarningsExposure.qualifiedClockDate)
              : 'No Roth IRA'}
          </Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Met before age 59½</Text>
          <Text style={styles.summaryValue}>
            {rothIraEarningsExposure.isQualifiedClockMetBy59_5 ? 'Yes' : 'No'}
          </Text>
        </View>
        {rothIraEarningsExposure.qualifiedClockDate ? (
        <Text style={styles.alertDisclaimer}>
          {rothIraEarningsExposure.isQualifiedClockMetBy59_5
            ? `Roth IRA earnings will be fully tax-free from ${formatted59Date}.`
            : `Roth IRA earnings withdrawn after ${formatted59Date} stay taxable until the clock is met.`}
        </Text>
        ) : null}
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Taxable earnings exposure</Text>
          <Text style={styles.summaryValue}>{formatCurrency(rothIraEarningsExposure.potentialTaxableEarningsAmount)}</Text>
        </View>
        <Pressable onPress={() => setShowRothMaturityDetails((value) => !value)}>
          <Text style={styles.helperToggleText}>
            Details {showRothMaturityDetails ? '▲' : '▼'}
          </Text>
        </Pressable>
        {showRothMaturityDetails ? (
          <>
            {rothIraEarningsExposure.potentialTaxableEarningsLots.slice(0, 2).map((lot) => (
              <Text key={lot.id} style={styles.gapItem}>
                • Earnings lot: {lot.label} ({formatCurrency(lot.amount)})
              </Text>
            ))}
            <Text style={styles.alertDisclaimer}>
              One clock per person, starting with the first contribution to any Roth IRA. It only affects
              whether earnings come out tax-free; it does not gate penalty-free access to basis.
            </Text>
          </>
        ) : null}
      </View>

      <View style={styles.infoCard}>
        <Text style={styles.gapHeading}>Rule of 55 status</Text>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Qualifying separation from</Text>
          <Text style={styles.summaryValue}>{formattedRule55Date}</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Eligibility today</Text>
          <Text style={styles.summaryValue}>{rule55.isAgeEligibleNow ? 'Leaving now would qualify' : 'Too early to qualify'}</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Current employer plans</Text>
          <Text style={styles.summaryValue}>{rule55.currentPlans.length}</Text>
        </View>
        <Pressable onPress={() => setShowRule55StatusDetails((value) => !value)}>
          <Text style={styles.helperToggleText}>
            Details {showRule55StatusDetails ? '▲' : '▼'}
          </Text>
        </Pressable>
        {showRule55StatusDetails ? (
          <>
            {rule55.terminatedPlans.map((plan) => (
              <Text key={plan.id} style={styles.gapItem}>
                • {plan.providerName ?? plan.employerName} • {plan.employerName}: terminated {plan.terminationDate ? formatDate(plan.terminationDate) : 'date not set'}
              </Text>
            ))}
            {rule55.currentPlans.map((plan) => (
              <Text key={plan.id} style={styles.gapItem}>
                • {plan.providerName ?? plan.employerName} • {plan.employerName}: current employment
              </Text>
            ))}
          </>
        ) : null}
      </View>

      {dataGaps.length > 0 ? (
      <View style={styles.infoCard}>
        <Text style={styles.gapHeading}>Known data gaps</Text>
        <Text style={styles.gapItem}>{dataGaps.length} tracked assumptions still need confirmation.</Text>
        <Pressable onPress={() => setShowDataGapsDetails((value) => !value)}>
          <Text style={styles.helperToggleText}>
            Details {showDataGapsDetails ? '▲' : '▼'}
          </Text>
        </Pressable>
        {showDataGapsDetails
          ? dataGaps.map((gap) => (
              <Text key={gap} style={styles.gapItem}>
                • {gap}
              </Text>
            ))
          : null}
      </View>
      ) : null}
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
  heading: {
    fontSize: 32,
    fontWeight: '700',
    marginBottom: 8,
    color: '#0f172a',
  },
  subheading: {
    fontSize: 16,
    color: '#475569',
    marginBottom: 8,
  },
  complianceNote: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 14,
  },
  proRataInputCard: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 10,
    marginBottom: 14,
  },
  proRataHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  proRataInputTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 6,
  },
  proRataChevron: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 6,
  },
  helperToggleText: {
    fontSize: 12,
    color: '#1d4ed8',
    fontWeight: '600',
    marginTop: 4,
    marginBottom: 6,
  },
  proRataInfoText: {
    fontSize: 11,
    color: '#334155',
    marginBottom: 8,
  },
  proRataInputLabel: {
    fontSize: 12,
    color: '#475569',
    marginBottom: 4,
  },
  proRataInputField: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    color: '#0f172a',
    marginBottom: 10,
  },
  proRataInputHelper: {
    fontSize: 11,
    color: '#64748b',
    marginBottom: 8,
  },
  alertCard: {
    borderWidth: 1,
    borderColor: '#fde68a',
    backgroundColor: '#fffbeb',
    borderRadius: 10,
    padding: 10,
    marginBottom: 14,
  },
  alertCardHigh: {
    borderColor: '#f59e0b',
    backgroundColor: '#fef3c7',
  },
  alertTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#92400e',
    marginBottom: 6,
  },
  alertMessage: {
    fontSize: 13,
    color: '#78350f',
    marginBottom: 6,
  },
  alertAction: {
    fontSize: 12,
    color: '#92400e',
    marginBottom: 3,
  },
  alertDisclaimer: {
    fontSize: 11,
    color: '#7c2d12',
    marginTop: 6,
  },
  alertButton: {
    marginTop: 8,
    alignSelf: 'flex-start',
    backgroundColor: '#92400e',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  alertButtonText: {
    fontSize: 12,
    color: '#ffffff',
    fontWeight: '600',
  },
  importCard: {
    borderWidth: 1,
    borderColor: '#dbeafe',
    backgroundColor: '#eff6ff',
    borderRadius: 10,
    padding: 10,
    marginBottom: 14,
  },
  importTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1d4ed8',
    marginBottom: 6,
  },
  importItem: {
    fontSize: 13,
    color: '#1e3a8a',
    marginBottom: 2,
  },
  importWarning: {
    fontSize: 12,
    color: '#92400e',
    marginTop: 3,
  },
  mappingItem: {
    fontSize: 12,
    color: '#1e3a8a',
    marginTop: 4,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 8,
    marginBottom: 4,
  },
  filterChip: {
    borderWidth: 1,
    borderColor: '#bfdbfe',
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 8,
    backgroundColor: '#ffffff',
  },
  filterChipAll: {
    borderColor: '#93c5fd',
    backgroundColor: '#eff6ff',
  },
  filterChipMapped: {
    borderColor: '#86efac',
    backgroundColor: '#f0fdf4',
  },
  filterChipSkipped: {
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
  },
  filterChipWarning: {
    borderColor: '#fcd34d',
    backgroundColor: '#fffbeb',
  },
  filterChipActive: {
    backgroundColor: '#2563eb',
    borderColor: '#2563eb',
  },
  filterChipText: {
    fontSize: 11,
    color: '#1e3a8a',
    textTransform: 'capitalize',
  },
  filterChipTextAll: {
    color: '#1d4ed8',
  },
  filterChipTextMapped: {
    color: '#166534',
  },
  filterChipTextSkipped: {
    color: '#475569',
  },
  filterChipTextWarning: {
    color: '#a16207',
  },
  filterChipTextActive: {
    color: '#ffffff',
  },
  cardNote: {
    fontSize: 12,
    color: '#64748b',
    marginTop: -8,
    marginBottom: 12,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    paddingVertical: 8,
  },
  toggleLabel: {
    flex: 1,
    fontSize: 14,
    color: '#334155',
    marginRight: 12,
  },
  unvestedCard: {
    borderWidth: 1,
    borderColor: '#fed7aa',
    backgroundColor: '#fff7ed',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  unvestedTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#9a3412',
    marginBottom: 4,
  },
  unvestedText: {
    fontSize: 12,
    color: '#7c2d12',
    marginBottom: 4,
  },
  unvestedAmount: {
    fontSize: 12,
    fontWeight: '600',
    color: '#9a3412',
  },
  settingsInlineButton: {
    alignSelf: 'flex-start',
    marginTop: 6,
    backgroundColor: '#1d4ed8',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  settingsInlineButtonText: {
    fontSize: 12,
    color: '#ffffff',
    fontWeight: '600',
  },
  conditionalActionCard: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  conditionalActionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 4,
  },
  conditionalActionAmount: {
    fontSize: 14,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 4,
  },
  conditionalActionText: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 2,
  },
  conditionalPassiveCard: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  conditionalPassiveTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 4,
  },
  conditionalPassiveAmount: {
    fontSize: 14,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 4,
  },
  conditionalPassiveText: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 2,
  },
  conditionalPassiveReason: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 3,
  },
  rule55InfoCard: {
    borderWidth: 1,
    borderColor: '#dbeafe',
    backgroundColor: '#eff6ff',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  rule55InfoTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1d4ed8',
    marginBottom: 4,
  },
  rule55InfoChecklistTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1e3a8a',
    marginTop: 4,
    marginBottom: 4,
  },
  rule55InfoText: {
    fontSize: 12,
    color: '#1e3a8a',
    marginBottom: 4,
  },
  autoUnlockCard: {
    borderWidth: 1,
    borderColor: '#bfdbfe',
    backgroundColor: '#eff6ff',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  autoUnlockTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1d4ed8',
    marginBottom: 4,
  },
  autoUnlockText: {
    fontSize: 12,
    color: '#1e3a8a',
    marginBottom: 4,
  },
  infoCard: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 3,
  },
  summaryLabel: {
    fontSize: 12,
    color: '#475569',
  },
  summaryValue: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0f172a',
  },
  gapHeading: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 6,
  },
  gapItem: {
    fontSize: 13,
    color: '#475569',
    marginBottom: 4,
  },
});
