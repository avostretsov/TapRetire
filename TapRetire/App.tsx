import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { SafeAreaView, StyleSheet } from 'react-native';
import { HomeScreen } from './src/screens/HomeScreen';
import { BreakdownScreen } from './src/screens/BreakdownScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { AccountDetailScreen } from './src/screens/AccountDetailScreen';
import { AccountEditScreen, AccountEditTarget } from './src/screens/AccountEditScreen';
import { LotEditScreen } from './src/screens/LotEditScreen';
import { WelcomeScreen } from './src/screens/WelcomeScreen';
import {
  AccessLot,
  calculate59_5Date,
  calculateConversionUnlocks,
  EmploymentPlan,
  RetirementProfile,
} from './src/domain/penaltyFree';
import { BreakdownViewModel } from './src/screens/breakdownTypes';
import {
  buildTrackedAccounts,
  IraAccount,
  resolveLotAccountId,
  toRothIraAccounts,
} from './src/domain/accounts';
import { realignAgeGatedLots } from './src/domain/lotKinds';
import {
  createDemoUserData,
  createEmptyUserData,
  deserializeUserData,
  removeEmploymentPlan,
  removeIraAccount,
  serializeUserData,
  USER_DATA_KEY,
  UserData,
} from './src/domain/userData';

// Keys written by builds before user data entry; read once when loading the demo, then removed.
const LEGACY_TAXABLE_OVERRIDES_KEY = 'tapretire.lot.taxable-overrides.v1';
const LEGACY_PRO_RATA_INPUT_KEY = 'tapretire.pro-rata-input.v1';
const LEGACY_KEYS = [
  LEGACY_TAXABLE_OVERRIDES_KEY,
  LEGACY_PRO_RATA_INPUT_KEY,
  'tapretire.onboarding.completed.v1',
  'tapretire.onboarding.answers.v1',
];

async function applyLegacyDemoSettings(data: UserData): Promise<UserData> {
  try {
    const [overridesRaw, proRataRaw] = await Promise.all([
      AsyncStorage.getItem(LEGACY_TAXABLE_OVERRIDES_KEY),
      AsyncStorage.getItem(LEGACY_PRO_RATA_INPUT_KEY),
    ]);
    const overrides = overridesRaw ? (JSON.parse(overridesRaw) as Record<string, unknown>) : {};
    const proRata = proRataRaw ? (JSON.parse(proRataRaw) as Record<string, unknown>) : {};
    const balance = proRata.traditionalIraPretaxBalance;

    return {
      ...data,
      lots: data.lots.map((lot) => {
        const override = overrides[lot.id];
        return typeof override === 'number' && Number.isFinite(override)
          ? { ...lot, taxableConversionPortion: Math.max(0, Math.min(lot.amount, override)) }
          : lot;
      }),
      proRataInput:
        typeof balance === 'number' && balance > 0
          ? { traditionalIraPretaxBalance: balance }
          : data.proRataInput,
    };
  } catch {
    return data;
  }
}

type PrimaryRouteState =
  | { name: 'home' }
  | { name: 'settings' }
  | {
      name: 'breakdown';
      breakdown: BreakdownViewModel;
    };

type AccountDetailRoute = {
  name: 'accountDetail';
  accountId: string;
  parentRoute: PrimaryRouteState;
};

type RouteState =
  | PrimaryRouteState
  | AccountDetailRoute
  | {
      name: 'accountEdit';
      target: AccountEditTarget;
      parentRoute: PrimaryRouteState | AccountDetailRoute;
    }
  | {
      name: 'lotEdit';
      accountId: string;
      lotId?: string;
      parentRoute: AccountDetailRoute;
    };

export default function App() {
  const [userData, setUserData] = useState<UserData | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [route, setRoute] = useState<RouteState>({ name: 'home' });

  useEffect(() => {
    let isMounted = true;

    async function loadUserData() {
      try {
        const raw = await AsyncStorage.getItem(USER_DATA_KEY);
        if (isMounted && raw) {
          setUserData(deserializeUserData(raw));
        }
      } catch {
        return;
      } finally {
        if (isMounted) {
          setIsLoaded(true);
        }
      }
    }

    loadUserData();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!isLoaded) {
      return;
    }

    async function saveUserData() {
      try {
        if (userData) {
          await AsyncStorage.setItem(USER_DATA_KEY, serializeUserData(userData));
        } else {
          await AsyncStorage.removeItem(USER_DATA_KEY);
        }
      } catch {
        return;
      }
    }

    saveUserData();
  }, [userData, isLoaded]);

  async function startWithData(data: UserData) {
    const prepared = data.isDemo ? await applyLegacyDemoSettings(data) : data;
    setUserData(prepared);
    setRoute({ name: 'home' });
    try {
      await AsyncStorage.multiRemove(LEGACY_KEYS);
    } catch {
      return;
    }
  }

  function updateData(updater: (current: UserData) => UserData) {
    setUserData((current) => (current ? updater(current) : current));
  }

  if (!isLoaded) {
    return <SafeAreaView style={styles.container} />;
  }

  if (!userData) {
    return (
      <SafeAreaView style={styles.container}>
        <WelcomeScreen
          onStart={(profile) => startWithData(createEmptyUserData(profile))}
          onExploreDemo={() => startWithData(createDemoUserData())}
        />
        <StatusBar style="auto" />
      </SafeAreaView>
    );
  }

  const { profile, iraAccounts, employmentPlans, lots, proRataInput } = userData;
  const rothIraAccounts = toRothIraAccounts(iraAccounts);
  const trackedAccounts = buildTrackedAccounts(employmentPlans, iraAccounts, lots);
  const setEmploymentPlans = (plans: EmploymentPlan[]) =>
    updateData((current) => ({ ...current, employmentPlans: plans }));
  const setLots = (nextLots: AccessLot[]) => updateData((current) => ({ ...current, lots: nextLots }));
  const updateProfile = (nextProfile: RetirementProfile) =>
    updateData((current) => ({
      ...current,
      profile: nextProfile,
      lots: realignAgeGatedLots(current.lots, current.profile, nextProfile),
    }));
  const findAccount = (accountId: string) =>
    trackedAccounts.find((account) => account.id === accountId);
  const lotsForAccount = (accountId: string) =>
    lots.filter((lot) => resolveLotAccountId(lot, trackedAccounts, employmentPlans) === accountId);
  const openAccount = (accountId: string, parentRoute: PrimaryRouteState) =>
    setRoute({ name: 'accountDetail', accountId, parentRoute });

  function renderRoute() {
    if (route.name === 'home') {
      return (
        <HomeScreen
          profile={profile}
          rothIraAccounts={rothIraAccounts}
          dataGaps={userData?.dataGaps ?? []}
          isDemo={userData?.isDemo ?? false}
          employmentPlans={employmentPlans}
          lots={lots}
          proRataInput={proRataInput}
          taxInputs={userData?.taxInputs}
          onTaxInputsChange={(taxInputs) => updateData((current) => ({ ...current, taxInputs }))}
          onOpenBreakdown={(breakdown) => setRoute({ name: 'breakdown', breakdown })}
          onOpenSettings={() => setRoute({ name: 'settings' })}
        />
      );
    }

    if (route.name === 'settings') {
      return (
        <SettingsScreen
          profile={profile}
          isDemo={userData?.isDemo ?? false}
          iraAccounts={iraAccounts}
          employmentPlans={employmentPlans}
          lots={lots}
          proRataInput={proRataInput}
          onProfileChange={updateProfile}
          onEmploymentPlansChange={setEmploymentPlans}
          onLotsChange={setLots}
          onProRataInputChange={(input) =>
            updateData((current) => ({ ...current, proRataInput: input }))
          }
          onOpenAccount={(accountId) => openAccount(accountId, { name: 'settings' })}
          onAddAccount={(kind) =>
            setRoute({
              name: 'accountEdit',
              target: { kind },
              parentRoute: { name: 'settings' },
            })
          }
          onResetData={() => {
            setUserData(null);
            setRoute({ name: 'home' });
          }}
          onBack={() => setRoute({ name: 'home' })}
        />
      );
    }

    if (route.name === 'breakdown') {
      return (
        <BreakdownScreen
          breakdown={route.breakdown}
          employmentPlans={employmentPlans}
          lots={lots}
          trackedAccounts={trackedAccounts}
          onOpenAccount={(accountId) =>
            openAccount(accountId, { name: 'breakdown', breakdown: route.breakdown })
          }
          onOpenSettings={() => setRoute({ name: 'settings' })}
          onBack={() => setRoute({ name: 'home' })}
        />
      );
    }

    if (route.name === 'accountEdit') {
      const { target } = route;
      const ira = target.kind === 'ira' ? iraAccounts.find((item) => item.id === target.id) : undefined;
      const plan =
        target.kind === 'plan' ? employmentPlans.find((item) => item.id === target.id) : undefined;
      const backToSettings = () => setRoute({ name: 'settings' });

      return (
        <AccountEditScreen
          target={target}
          iraAccount={ira}
          employmentPlan={plan}
          onSaveIra={(account: IraAccount) => {
            updateData((current) => ({
              ...current,
              iraAccounts: current.iraAccounts.some((item) => item.id === account.id)
                ? current.iraAccounts.map((item) => (item.id === account.id ? account : item))
                : [...current.iraAccounts, account],
            }));
            setRoute(route.parentRoute);
          }}
          onSavePlan={(savedPlan: EmploymentPlan) => {
            updateData((current) => ({
              ...current,
              employmentPlans: current.employmentPlans.some((item) => item.id === savedPlan.id)
                ? current.employmentPlans.map((item) => (item.id === savedPlan.id ? savedPlan : item))
                : [...current.employmentPlans, savedPlan],
            }));
            setRoute(route.parentRoute);
          }}
          onDelete={() => {
            if (target.kind === 'ira' && target.id) {
              updateData((current) => removeIraAccount(current, target.id as string));
            }
            if (target.kind === 'plan' && target.id) {
              updateData((current) => removeEmploymentPlan(current, target.id as string));
            }
            backToSettings();
          }}
          onBack={() => setRoute(route.parentRoute)}
        />
      );
    }

    if (route.name === 'lotEdit') {
      const account = findAccount(route.accountId);
      if (!account) {
        return null;
      }
      return (
        <LotEditScreen
          account={account}
          profile={profile}
          lot={route.lotId ? lots.find((lot) => lot.id === route.lotId) : undefined}
          onSave={(savedLot) => {
            updateData((current) => ({
              ...current,
              lots: current.lots.some((lot) => lot.id === savedLot.id)
                ? current.lots.map((lot) => (lot.id === savedLot.id ? savedLot : lot))
                : [...current.lots, savedLot],
            }));
            setRoute(route.parentRoute);
          }}
          onDelete={(lotId) => {
            updateData((current) => ({
              ...current,
              lots: current.lots.filter((lot) => lot.id !== lotId),
            }));
            setRoute(route.parentRoute);
          }}
          onBack={() => setRoute(route.parentRoute)}
        />
      );
    }

    const account = findAccount(route.accountId);
    if (!account) {
      return null;
    }
    const detailRoute = route;
    return (
      <AccountDetailScreen
        account={account}
        lots={lotsForAccount(route.accountId)}
        conversionUnlocks={calculateConversionUnlocks(
          lots.filter((lot) => !lot.isContingent),
          calculate59_5Date(profile.dateOfBirth),
        )}
        onLotsChange={(updatedAccountLots) => {
          const byId = updatedAccountLots.reduce<Record<string, AccessLot>>((acc, lot) => {
            acc[lot.id] = lot;
            return acc;
          }, {});
          setLots(lots.map((lot) => byId[lot.id] ?? lot));
        }}
        onEditAccount={() =>
          setRoute({
            name: 'accountEdit',
            target: account.employmentPlanId
              ? { kind: 'plan', id: account.employmentPlanId }
              : { kind: 'ira', id: account.id },
            parentRoute: detailRoute,
          })
        }
        onAddLot={() =>
          setRoute({ name: 'lotEdit', accountId: account.id, parentRoute: detailRoute })
        }
        onEditLot={(lotId) =>
          setRoute({ name: 'lotEdit', accountId: account.id, lotId, parentRoute: detailRoute })
        }
        onBack={() => setRoute(route.parentRoute)}
      />
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {renderRoute()}
      <StatusBar style="auto" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
});
