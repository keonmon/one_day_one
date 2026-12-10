import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BlurTargetView } from 'expo-blur';
import {
  ActivityIndicator, Animated, AppState, BackHandler, Modal, PanResponder, Platform,
  Pressable, StatusBar, StyleSheet, Text, View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  completeChallenge, createChallenge, deleteChallenge, getChallengeOrder, getOnboardingComplete, getOnboardingDraft, getPrimaryChallengeId, listAllRecords,
  getThemePreference, listChallenges, saveRecord, seedDemoData,
  setChallengeOrder, setChallengePlan, setOnboardingComplete, setPrimaryChallengeId, setTarget,
} from './src/data/database';
import { applyRecordOutcome, canEditDate, canRecordChallengeToday, challengeStats, dayNumber, localDateKey, nextChallengeTarget, upcomingChallengeGoal,
  type Challenge, type ChallengePlan, type DashboardPeriod, type DayRecord,
} from './src/domain/challenge';
import { getReminderPermission, openReminderPermission, reconcileReminderSchedule } from './src/services/reminders';
import type { ReminderPermission } from './src/services/reminderPermission';
import { useAdMob } from './src/services/adMob';
import { AdSpace } from './src/components/AdSpace';
import { ChallengeCalendar } from './src/components/ChallengeCalendar';
import { ChallengeDetails, CreateChallenge, defaultReminderDraft, type ReminderDraft } from './src/components/ChallengeForms';
import { Icon } from './src/components/Icon';
import { NavigationMenu } from './src/components/NavigationMenu';
import { Onboarding } from './src/components/Onboarding';
import { onboardingTitle, type OnboardingPlan } from './src/content/onboarding';
import { OverviewDashboard, type DashboardStatus } from './src/components/OverviewDashboard';
import { Pager, useWebInert, type PagerHandle } from './src/components/Pager';
import { GoalConfetti } from './src/components/RecordConfetti';
import { RecordFeedback, type SavedRecordFeedback } from './src/components/RecordFeedback';
import { canReorderChallenges, ReorderableChallenges } from './src/components/ReorderableChallenges';
import { Settings } from './src/components/Settings';
import { SplashOverlay } from './src/components/SplashOverlay';
import { ActionPressable, AddChallengeButton, Button, Panel, styles, ThemeToggle, WarmPanel } from './src/components/ui';
import { useReducedMotion } from './src/components/useReducedMotion';
import { useThemeTransition } from './src/components/useThemeTransition';

type Screen = { type: 'calendar' | 'dashboard' }
  | { type: 'create'; plan?: OnboardingPlan; finishOnboarding: boolean }
  | { type: 'detail'; id: number; fromDashboard: boolean };
const CALENDAR: Screen = { type: 'calendar' };
const EMPTY_RECORDS: DayRecord[] = [];
const SHOW_DEMO = __DEV__ || (Platform.OS === 'web' && Boolean(process.env.EXPO_PUBLIC_PREVIEW_ID));
const CHIP_ROW_INSET = 16;
const CHIP_CONTROL_WIDTH = 48;
const CHIP_CONTROL_GAP = 6;
const CALENDAR_TABS = [
  { status: 'active', label: '내 챌린지' },
  { status: 'completed', label: '완료된 챌린지' },
] as const;

function sortChallenges(challenges: Challenge[], order: number[], primary: number | null) {
  const rank = new Map(order.map((id, index) => [id, index]));
  return [...challenges].sort((a, b) => {
    if (a.id === primary || b.id === primary) return Number(b.id === primary) - Number(a.id === primary);
    return (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity) || a.id - b.id;
  });
}

export default function App() {
  return <SafeAreaProvider><AppContent /></SafeAreaProvider>;
}

function AppContent() {
  const launchBlurTarget = useRef<React.ComponentRef<typeof View>>(null);
  const [launchVisible, setLaunchVisible] = useState(true);
  const [launchThemeReady, setLaunchThemeReady] = useState(false);
  const [initialLoadFinished, setInitialLoadFinished] = useState(false);
  const finishLaunch = useCallback(() => setLaunchVisible(false), []);
  const launchInert = useWebInert(launchVisible);
  const [screen, setScreen] = useState<Screen>(CALENDAR);
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsedMenuSections, setCollapsedMenuSections] = useState({ active: false, completed: true });
  const [onboardingDraft, setOnboardingDraft] = useState<OnboardingPlan>();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [previewOnboarding, setPreviewOnboarding] = useState(false);
  const [permission, setPermission] = useState<ReminderPermission>('checking');
  const [reminderSyncFailed, setReminderSyncFailed] = useState(false);
  const [period, setPeriod] = useState<DashboardPeriod>('all');
  const [dashboardStatus, setDashboardStatus] = useState<DashboardStatus>('all');
  const [dashboardCalendar, setDashboardCalendar] = useState(false);
  const [calendarStatus, setCalendarStatus] = useState<Challenge['status']>('active');
  const [calendarEditing, setCalendarEditing] = useState(false);
  const [orderBusy, setOrderBusy] = useState(false);
  const [goalId, setGoalId] = useState<number | null>(null);
  const [goalBusy, setGoalBusy] = useState(false);
  const [goalError, setGoalError] = useState('');
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  const [items, setItems] = useState<Challenge[]>([]);
  const [records, setRecords] = useState<Record<number, DayRecord[]>>({});
  const [primaryId, setPrimaryId] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const [today, setToday] = useState(localDateKey);
  const [notice, setNotice] = useState('');
  const [record, setRecord] = useState<{ id: number; date: string; todayOnly?: boolean } | null>(null);
  const [pledgeId, setPledgeId] = useState<number | null>(null);
  const [savedFeedback, setSavedFeedback] = useState<SavedRecordFeedback | null>(null);
  const [recordBusy, setRecordBusy] = useState(false);
  const orderLock = useRef(false);
  const goalLock = useRef(false);
  const permissionRequest = useRef(0);
  const recordLock = useRef(false);
  const feedbackKey = useRef(0);
  const navigation = useRef(false);
  const pager = useRef<PagerHandle>(null);
  const translate = useRef(new Animated.Value(0)).current;
  const ads = useAdMob(onboarded === true && !previewOnboarding);
  const reduceMotion = useReducedMotion();
  const { isDark, targetPalette, palette: c, preference: themePreference, restoreTheme, selectTheme, toggleTheme } = useThemeTransition(reduceMotion);
  const showThemeSaveError = () => setNotice('화면 모드를 저장하지 못했어요.');
  const detail = screen.type === 'detail' ? items.find(item => item.id === screen.id) : undefined;
  const goal = items.find(item => item.id === goalId);
  const nextGoal = goal && upcomingChallengeGoal(goal, today);
  const goalStats = goal && challengeStats(goal, records[goal.id] ?? EMPTY_RECORDS, today);
  const todayGoalOutcome = goalStats?.goalDate === today && goal
    ? records[goal.id]?.find(day => day.date === today)?.outcome : undefined;
  const goalDayUnrecorded = goal?.status === 'active' && dayNumber(goal.startDate, today) === goal.targetDays &&
    !records[goal.id]?.some(day => day.date === today);
  const recordOutcome = record && records[record.id]?.find(day => day.date === record.date)?.outcome;
  const pledgePlan = items.find(item => item.id === pledgeId)?.plan;
  const fromDashboard = screen.type === 'detail' && screen.fromDashboard;
  const activeItems = useMemo(() => items.filter(item => item.status === 'active'), [items]);
  const completedItems = useMemo(() => items.filter(item => item.status === 'completed'), [items]);
  const calendarItems = calendarStatus === 'active' ? activeItems : completedItems;
  const selectedIndex = Math.max(0, calendarItems.findIndex(item => item.id === selectedId));
  const calendarSelectedId = calendarItems[selectedIndex]?.id ?? null;
  const adScreen = settingsOpen ? 'settings' : screen.type;
  const canReorderCalendar = canReorderChallenges(calendarItems, primaryId);
  const chipControls = Number(calendarStatus === 'active') + Number(calendarEditing);
  const chipListWidth = width - CHIP_ROW_INSET * 2 - chipControls * (CHIP_CONTROL_WIDTH + CHIP_CONTROL_GAP);
  // Keep the chip widths when the add button moves back into the scrollable list.
  const chipStep = Math.max(1, Math.floor(chipListWidth / 2.2));
  const resumeOnboarding = items.length === 0 && onboardingDraft;
  const calendarHidden = screen.type !== 'calendar' || settingsOpen;
  const dashboardHidden = screen.type !== 'dashboard' || settingsOpen;
  const currentFeedback = !calendarHidden && !menuOpen && savedFeedback?.challengeId === calendarSelectedId ? savedFeedback : null;
  const calendarInert = useWebInert(calendarHidden);
  const dashboardInert = useWebInert(dashboardHidden);
  const detailsInert = useWebInert(settingsOpen);

  const clearFeedback = useCallback((key: number) => {
    setSavedFeedback(current => current?.key === key ? null : current);
  }, []);
  useEffect(() => {
    if (savedFeedback && !currentFeedback) clearFeedback(savedFeedback.key);
  }, [savedFeedback, currentFeedback, clearFeedback]);

  const load = useCallback(async (preferred?: number) => {
    const [challenges, allRecords, savedPrimary, order] = await Promise.all([
      listChallenges(), listAllRecords(), getPrimaryChallengeId(), getChallengeOrder(),
    ]);
    const ordered = sortChallenges(challenges, order, null);
    const primary = ordered.find(item => item.id === savedPrimary && item.status === 'active')
      ?? ordered.find(item => item.status === 'active');
    const nextPrimary = primary?.id ?? null;
    const next = primary ? [primary, ...ordered.filter(item => item.id !== primary.id)] : ordered;
    const selected = next.find(item => item.id === preferred) ?? next[0];
    if (savedPrimary !== nextPrimary) {
      try { await setPrimaryChallengeId(nextPrimary, next.map(item => item.id)); }
      catch { setNotice('변경된 대표 챌린지를 저장하지 못했어요.'); }
    }
    setItems(next);
    setRecords(allRecords);
    setPrimaryId(nextPrimary);
    setSelectedId(selected?.id ?? null);
    setCalendarStatus(selected?.status ?? 'active');
  }, []);

  const syncReminders = useCallback(async () => {
    try {
      await reconcileReminderSchedule();
      setReminderSyncFailed(false);
      return true;
    } catch {
      setReminderSyncFailed(true);
      return false;
    }
  }, []);

  const initialize = useCallback(() => {
    setNotice('');
    const themeLoad = getThemePreference()
      .then(restoreTheme)
      .finally(() => setLaunchThemeReady(true));
    Promise.all([load(), getOnboardingComplete(), getOnboardingDraft(), themeLoad])
      .then(([, completed, draft]) => {
        setOnboardingDraft(draft);
        setOnboarded(completed);
        void syncReminders();
      })
      .catch(() => setNotice('저장된 데이터를 불러오지 못했어요.'))
      .finally(() => setInitialLoadFinished(true));
  }, [load, restoreTheme, syncReminders]);
  useEffect(initialize, [initialize]);
  const refreshPermission = useCallback(async (request = false) => {
    const generation = ++permissionRequest.current;
    try {
      const value = await (request ? openReminderPermission() : getReminderPermission());
      if (generation === permissionRequest.current) setPermission(value);
      if (request && value === 'granted') void syncReminders();
    } catch {
      if (generation === permissionRequest.current) setPermission('error');
    }
  }, [syncReminders]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const updateDate = () => {
      clearTimeout(timer);
      const now = new Date();
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      setToday(localDateKey(now));
      timer = setTimeout(updateDate, Math.min(60_000, midnight.getTime() - now.getTime() + 50));
    };
    updateDate();
    void refreshPermission();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') { updateDate(); void refreshPermission(); void syncReminders(); }
      else clearTimeout(timer);
    });
    return () => { subscription.remove(); clearTimeout(timer); };
  }, [refreshPermission, syncReminders]);

  const returnToCalendar = useCallback(() => {
    if (navigation.current) return;
    navigation.current = true;
    Animated.timing(translate, { toValue: width, duration: 150, useNativeDriver: Platform.OS !== 'web' })
      .start(({ finished }) => {
        navigation.current = false;
        if (finished) setScreen(CALENDAR);
      });
  }, [translate, width]);

  const goBack = useCallback(() => {
    if (fromDashboard || (screen.type === 'calendar' && dashboardCalendar)) {
      translate.setValue(0);
      setDashboardCalendar(false);
      setScreen({ type: 'dashboard' });
    } else returnToCalendar();
  }, [fromDashboard, screen.type, dashboardCalendar, translate, returnToCalendar]);

  const closeGesture = PanResponder.create({
    onMoveShouldSetPanResponder: (_, state) =>
      !fromDashboard && !navigation.current && state.x0 < 28 && state.dx > 10 && state.dx > Math.abs(state.dy) * 1.5,
    onPanResponderMove: (_, state) => translate.setValue(Math.max(0, Math.min(width, state.dx))),
    onPanResponderRelease: (_, state) => {
      if (state.dx > width * 0.22 || state.vx > 0.55) returnToCalendar();
      else Animated.spring(translate, { toValue: 0, useNativeDriver: Platform.OS !== 'web' }).start();
    },
    onPanResponderTerminate: () => Animated.spring(translate, { toValue: 0, useNativeDriver: Platform.OS !== 'web' }).start(),
  });

  useEffect(() => {
    if (screen.type !== 'calendar' || menuOpen || settingsOpen) setCalendarEditing(false);
  }, [screen.type, menuOpen, settingsOpen]);

  useEffect(() => {
    if (calendarEditing) {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        setCalendarEditing(false);
        return true;
      });
      return () => subscription.remove();
    }
    if (screen.type === 'calendar' && !settingsOpen && !previewOnboarding && !dashboardCalendar) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (previewOnboarding) setPreviewOnboarding(false);
      else if (settingsOpen) setSettingsOpen(false);
      else goBack();
      return true;
    });
    return () => subscription.remove();
  }, [screen.type, goBack, settingsOpen, previewOnboarding, calendarEditing, dashboardCalendar]);

  const openDetails = useCallback((id: number, fromDashboard = false) => {
    translate.setValue(0);
    setScreen({ type: 'detail', id, fromDashboard });
  }, [translate]);
  const showCreate = (plan?: OnboardingPlan, finishOnboarding = false) => {
    translate.setValue(0);
    setSettingsOpen(false);
    setDashboardCalendar(false);
    setScreen({ type: 'create', plan, finishOnboarding });
  };
  const openCreate = () => resumeOnboarding ? showCreate(resumeOnboarding, true) : showCreate();
  const openOverview = () => {
    translate.setValue(0);
    setSettingsOpen(false);
    setDashboardCalendar(false);
    setScreen({ type: 'dashboard' });
  };
  const openChallengeCalendar = (id: number, keepDashboardBack = screen.type === 'calendar' && dashboardCalendar) => {
    const challenge = items.find(item => item.id === id);
    if (!challenge) return;
    setMenuOpen(false);
    setSettingsOpen(false);
    setDashboardCalendar(keepDashboardBack);
    if (challenge.status === calendarStatus) {
      pager.current?.goTo(calendarItems.findIndex(item => item.id === id), false);
    } else {
      setCalendarEditing(false);
      setCalendarStatus(challenge.status);
    }
    setSelectedId(id);
    setScreen(CALENDAR);
  };
  const switchCalendarTab = (status: Challenge['status']) => {
    if (status === calendarStatus) return;
    setCalendarEditing(false);
    setCalendarStatus(status);
    setSelectedId((status === 'active' ? activeItems : completedItems)[0]?.id ?? null);
  };
  const openSettings = () => {
    setSettingsOpen(true);
    void refreshPermission();
  };
  const makePrimary = useCallback(async (id: number) => {
    if (orderLock.current || goalLock.current || !items.some(item => item.id === id && item.status === 'active')) return;
    orderLock.current = true;
    try {
      const next = sortChallenges(items, items.map(item => item.id), id);
      if (!await setPrimaryChallengeId(id, next.map(item => item.id))) return;
      setPrimaryId(id);
      setItems(next);
    } catch { setNotice('대표 챌린지를 저장하지 못했어요.'); }
    finally { orderLock.current = false; }
  }, [items]);
  async function moveChallenge(id: number, step: number) {
    const challenge = items.find(item => item.id === id);
    if (orderLock.current || !challenge || id === primaryId) return;
    const group = (challenge.status === 'active' ? activeItems : completedItems).slice();
    const from = group.findIndex(item => item.id === id);
    const to = from + step;
    if (to < 0 || to >= group.length || group[to].id === primaryId) return;
    orderLock.current = true;
    setOrderBusy(true);
    group.splice(from, 1);
    group.splice(to, 0, challenge);
    let index = 0;
    const next = items.map(item => item.status === challenge.status ? group[index++] : item);
    setItems(next);
    try { await setChallengeOrder(next.map(item => item.id)); }
    catch {
      setItems(current => sortChallenges(current, items.map(item => item.id), primaryId));
      setNotice('순서를 저장하지 못했어요. 이전 순서로 돌려놓았어요.');
    }
    finally { orderLock.current = false; setOrderBusy(false); }
  }
  const openRecord = useCallback((id: number, date: string) => {
    if (canEditDate(date)) setRecord({ id, date });
  }, []);
  const openPlan = useCallback((id: number) => setPledgeId(id), []);
  const openTodayRecord = useCallback((id: number) => {
    const date = localDateKey();
    setToday(date);
    const challenge = items.find(item => item.id === id);
    if (challenge && canRecordChallengeToday(challenge, date)) setRecord({ id, date, todayOnly: true });
  }, [items]);
  const openGoal = useCallback((id: number) => {
    setGoalError('');
    setGoalId(id);
  }, []);
  const goHome = () => {
    translate.setValue(0);
    setSettingsOpen(false);
    setCalendarEditing(false);
    setDashboardCalendar(false);
    setScreen(CALENDAR);
    if (items[0]) openChallengeCalendar(items[0].id, false);
    else switchCalendarTab('active');
  };
  const closeMenu = () => setMenuOpen(false);

  async function storeRecord(outcome: DayRecord['outcome'] | null) {
    if (!record || recordLock.current) return;
    const now = localDateKey();
    if (!canEditDate(record.date, now) || (record.todayOnly && record.date !== now)) {
      setToday(now);
      setRecord(null);
      setNotice('새로운 하루가 시작됐어요. 기록할 날을 캘린더에서 다시 골라 주세요.');
      return;
    }
    if (outcome === null && !recordOutcome) return;
    if (outcome === recordOutcome) { setRecord(null); return; }
    const challenge = items.find(item => item.id === record.id);
    if (!challenge) { setRecord(null); return; }
    const isToday = record.date === now;
    recordLock.current = true;
    setRecordBusy(true);
    try {
      await saveRecord(record.id, record.date, outcome);
      const updatedRecords = applyRecordOutcome(records[record.id] ?? EMPTY_RECORDS, record.date, outcome);
      setRecords(current => ({ ...current, [record.id]: updatedRecords }));
      if (outcome === null) {
        setSavedFeedback(current => current?.challengeId === record.id && current.date === record.date ? null : current);
        return;
      }
      setRecord(null);
      if (isToday && !recordOutcome && challenge.status === 'active' && dayNumber(challenge.startDate, now) === challenge.targetDays) {
        setToday(now);
        setSavedFeedback(null);
        openGoal(challenge.id);
        return;
      }
      setSavedFeedback({
        key: ++feedbackKey.current,
        challengeId: record.id,
        date: record.date,
        outcome,
        isToday,
        successfulDays: challengeStats(challenge, updatedRecords, now).successful,
        pledge: isToday ? challenge.plan?.response : undefined,
      });
    } catch {
      setRecord(null);
      setNotice(outcome === null ? '기록 선택을 취소하지 못했어요.' : '기록을 저장하지 못했어요.');
    } finally { recordLock.current = false; setRecordBusy(false); }
  }

  async function create(title: string, category: string, drafts: ReminderDraft[], plan?: ChallengePlan, finishOnboarding = false) {
    if (items.some(item => item.title.trim().toLowerCase() === title.toLowerCase())) {
      throw new Error('이미 사용 중인 챌린지 이름이에요.');
    }
    const id = await createChallenge(title, category, localDateKey(), drafts, plan, finishOnboarding);
    await load(id).catch(() => setNotice('챌린지는 저장됐지만 화면을 갱신하지 못했어요. 앱을 다시 열어 주세요.'));
    if (finishOnboarding) {
      setOnboardingDraft(undefined);
      setOnboarded(true);
    }
    setDashboardCalendar(false);
    setScreen(CALENDAR);
    if (drafts.length > 0 && !await syncReminders()) {
      setNotice('챌린지는 저장됐어요. 설정에서 알림 예약을 다시 시도해 주세요.');
    }
  }

  async function finishOnboarding(plan?: OnboardingPlan, start = false) {
    if (previewOnboarding) {
      setPreviewOnboarding(false);
      if (plan) showCreate(plan);
      return;
    }
    if (plan && start) {
      const drafts = permission === 'granted' ? [defaultReminderDraft(plan)] : [];
      await create(onboardingTitle(plan), plan.goal.category, drafts, { reason: plan.reason, response: plan.response }, true);
      return;
    }
    await setOnboardingComplete(plan);
    if (plan) {
      setOnboardingDraft(plan);
      showCreate(plan, true);
    }
    setOnboarded(true);
  }
  async function updatePlan(id: number, plan?: ChallengePlan) {
    await setChallengePlan(id, plan);
    setItems(current => current.map(item => item.id === id ? { ...item, plan } : item));
  }
  async function remove(challenge: Challenge) {
    await deleteChallenge(challenge.id);
    await load().catch(() => setNotice('챌린지는 삭제됐어요. 앱을 다시 열어 목록을 갱신해 주세요.'));
    setScreen(CALENDAR);
    if (!await syncReminders()) setNotice('챌린지는 삭제됐어요. 설정에서 알림 정리를 다시 시도해 주세요.');
  }
  async function applyGoal(challenge: Challenge, action: 'finish' | 'advance') {
    if (goalLock.current || dayNumber(challenge.startDate, localDateKey()) < challenge.targetDays) return;
    const target = nextChallengeTarget(challenge.targetDays);
    if (action === 'advance' && !target) return;
    const preferred = screen.type === 'calendar' || challenge.id === calendarSelectedId ? challenge.id : calendarSelectedId ?? undefined;
    goalLock.current = true;
    setGoalBusy(true);
    setGoalError('');
    try {
      if (action === 'finish') {
        await completeChallenge(challenge.id);
      } else if (target) {
        await setTarget(challenge.id, target);
      }
      setGoalId(null);
      await load(preferred).catch(() => setNotice('목표는 저장됐지만 화면을 갱신하지 못했어요. 앱을 다시 열어 주세요.'));
      void syncReminders().then(synced => {
        if (!synced) setNotice('목표는 저장됐어요. 설정에서 알림 갱신을 다시 시도해 주세요.');
      });
    } catch { setGoalError('목표를 저장하지 못했어요. 다시 시도해 주세요.'); }
    finally { goalLock.current = false; setGoalBusy(false); }
  }
  async function seed() {
    await seedDemoData(localDateKey());
    await load(selectedId ?? undefined);
  }

  let nameNumber = 1;
  while (items.some(item => item.title === `챌린지${nameNumber}`)) nameNumber++;

  const content = (
    <SafeAreaView ref={launchInert} style={[s.safe, { backgroundColor: c.bg }]}
      aria-hidden={launchVisible} accessibilityElementsHidden={launchVisible}
      importantForAccessibility={launchVisible ? 'no-hide-descendants' : 'auto'}>
      <View style={styles.frame} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
        {onboarded === null ? (
          <View style={s.center}>
            {notice ? <><Text style={{ color: c.ink }}>{notice}</Text><Button c={c} label="다시 시도" onPress={initialize} /></>
              : <ActivityIndicator color={c.accent} />}
          </View>
        ) : !onboarded || previewOnboarding ? (
          width > 0 && <Onboarding c={c} width={width} preview={previewOnboarding} onFinish={finishOnboarding} />
        ) : (
          <>
            <View style={styles.toolbar}>
              <Button c={c} label="" icon="menu" accessibilityLabel="메뉴 열기" onPress={() => setMenuOpen(true)} />
              <ActionPressable accessibilityRole="button" accessibilityLabel="ONE DAY ONE 홈" onPress={goHome} style={s.home}>
                <Text numberOfLines={1} style={[s.brand, { color: c.ink }]}>ONE DAY ONE</Text>
              </ActionPressable>
              <ThemeToggle c={c} isDark={isDark} reduceMotion={reduceMotion} onPress={() => toggleTheme(showThemeSaveError)} />
            </View>
            <View style={s.screenBody}>
              <View ref={calendarInert} style={s.calendarLayer} pointerEvents={calendarHidden ? 'none' : 'auto'}
                aria-hidden={calendarHidden} accessibilityElementsHidden={calendarHidden}
                importantForAccessibility={calendarHidden ? 'no-hide-descendants' : 'auto'}>
                <View style={s.calendarNavigation}>
                  <View accessibilityRole="tablist" accessibilityLabel="챌린지 상태" style={[s.calendarTabs, { backgroundColor: c.soft }]}>
                    {CALENDAR_TABS.map(({ status, label }) => {
                      const selected = status === calendarStatus;
                      return (
                        <ActionPressable key={status} accessibilityRole="tab" aria-selected={selected}
                          onPress={() => switchCalendarTab(status)} style={s.calendarTab}>
                          <View pointerEvents="none" style={[s.calendarTabFace, selected && { backgroundColor: c.accent }]}>
                            <Text style={[styles.buttonText, { color: selected ? c.onAccent : c.accent }]}>{label}</Text>
                          </View>
                        </ActionPressable>
                      );
                    })}
                  </View>
                  <Button c={c} label="전체 기록" icon="chart" iconSize={15} tone="outline"
                    style={s.overviewButton} onPress={dashboardCalendar ? goBack : openOverview} />
                </View>
                {calendarItems.length > 0 ? (
                  <>
                    <View style={s.nav}>
                      {width > 0 && <ReorderableChallenges key={calendarStatus} c={c} items={calendarItems} primaryId={primaryId}
                        horizontal step={chipStep}
                        selectedId={calendarSelectedId} editing={calendarEditing} busy={orderBusy}
                        listFooter={calendarStatus === 'active' ? <AddChallengeButton c={c} onPress={openCreate} /> : undefined}
                        onMove={(id, steps) => void moveChallenge(id, steps)}
                        renderItem={(item, state) => {
                          const selected = item.id === calendarSelectedId;
                          const color = selected ? c.onAccent : c.ink;
                          const showHandle = calendarEditing && state.movable;
                          return (
                            <ActionPressable accessibilityRole="button" accessibilityLabel={`${item.title}${item.id === primaryId ? ', 대표 챌린지' : ''}`}
                              onPress={calendarEditing ? undefined : () => openChallengeCalendar(item.id)}
                              onLongPress={!calendarEditing && !orderBusy && canReorderCalendar ? () => setCalendarEditing(true) : undefined}
                              aria-selected={selected} style={[s.chip, showHandle && s.chipWithHandle, {
                                backgroundColor: selected ? c.accent : state.floating ? c.soft : c.surface,
                                borderColor: selected || state.floating ? c.accent : c.line,
                              }]}>
                              {item.id === primaryId ? (
                                <View style={[s.chipStar, { backgroundColor: '#4b3026' }]}>
                                  <Icon name="star-filled" size={12} color="#ffda73" />
                                </View>
                              ) : <Icon name="star" size={12} color={color} />}
                              <Text numberOfLines={1} style={[styles.buttonText, { color }]}>{item.title}</Text>
                              {showHandle && <View pointerEvents="none" style={s.chipHandle}>
                                <Icon name="grip" color={color} size={15} />
                              </View>}
                            </ActionPressable>
                          );
                        }} />}
                      {calendarEditing && <Button c={c} label="" icon="check" accessibilityLabel="캘린더 순서 편집 완료" onPress={() => setCalendarEditing(false)} />}
                    </View>
                    {width > 0 && <Pager key={calendarItems.map(item => item.id).join(',')} ref={pager} width={width} initialIndex={selectedIndex}
                      scrollEnabled={!calendarEditing}
                      onPage={index => setSelectedId(calendarItems[index].id)}>
                      {calendarItems.map(item => (
                        <ChallengeCalendar key={item.id} c={!calendarHidden && item.id === calendarSelectedId ? c : targetPalette}
                          challenge={item} records={records[item.id] ?? EMPTY_RECORDS}
                          today={today} primary={item.id === primaryId} onPrimary={makePrimary} onDetails={openDetails} onRecord={openRecord}
                          reduceMotion={reduceMotion} compact={width <= 370}
                          feedbackKey={currentFeedback?.challengeId === item.id && currentFeedback.date === today ? currentFeedback.key : undefined}
                          onGoal={openGoal} onTodayRecord={openTodayRecord} onPlan={openPlan} />
                      ))}
                    </Pager>}
                  </>
                ) : (
                  <View style={s.center}>
                    <WarmPanel c={c} style={s.empty}>
                      <Text style={[styles.title, { color: c.ink }]}>
                        {calendarStatus === 'completed' ? '아직 완료한 챌린지가 없어요' : items.length ? '진행 중인 챌린지가 없어요' : '오늘, 한 걸음.'}
                      </Text>
                      <Text style={[styles.bodyText, { color: c.muted }]}>
                        {calendarStatus === 'completed' ? '마무리한 챌린지와 기록은 이곳에서 다시 볼 수 있어요.'
                          : resumeOnboarding ? `${onboardingTitle(resumeOnboarding)} 계획을 저장했어요.`
                            : '이어가고 싶은 변화가 있나요? 오늘 할 수 있는 만큼부터 시작해 봐요.'}
                      </Text>
                      {calendarStatus === 'active' && <Button c={c} label={resumeOnboarding ? '이어서 만들기' : items.length ? '새 챌린지 만들기' : '첫 챌린지 만들기'}
                        icon={resumeOnboarding ? 'edit' : 'plus'} tone="primary" onPress={openCreate} />}
                    </WarmPanel>
                  </View>
                )}
              </View>
              {(screen.type === 'dashboard' || dashboardCalendar || fromDashboard) && (
                <Animated.View ref={dashboardInert} style={[s.detail, {
                  backgroundColor: c.bg, opacity: screen.type === 'dashboard' ? 1 : 0, transform: [{ translateX: translate }],
                }]} pointerEvents={dashboardHidden ? 'none' : 'auto'}
                  aria-hidden={dashboardHidden} accessibilityElementsHidden={dashboardHidden}
                  importantForAccessibility={dashboardHidden ? 'no-hide-descendants' : 'auto'}
                  {...(screen.type === 'dashboard' ? closeGesture.panHandlers : undefined)}>
                  <View style={styles.toolbar}>
                    <Button c={c} icon="chevron-left" label="캘린더" onPress={goBack} />
                  </View>
                  <OverviewDashboard c={c} items={items} records={records} today={today} primaryId={primaryId}
                    period={period} onPeriod={setPeriod} onDetails={id => openDetails(id, true)}
                    status={dashboardStatus} onStatus={setDashboardStatus}
                    onChallenge={id => openChallengeCalendar(id, true)} onCreate={openCreate} />
                </Animated.View>
              )}
              {(screen.type === 'detail' || screen.type === 'create') && (
                <Animated.View ref={detailsInert} style={[s.detail, { backgroundColor: c.bg, transform: [{ translateX: translate }] }]}
                  pointerEvents={settingsOpen ? 'none' : 'auto'} accessibilityElementsHidden={settingsOpen} aria-hidden={settingsOpen}
                  importantForAccessibility={settingsOpen ? 'no-hide-descendants' : 'auto'} {...closeGesture.panHandlers}>
                  <View style={styles.toolbar}>
                    <Button c={c} icon="chevron-left" label={fromDashboard ? '전체 기록' : '캘린더'} onPress={goBack} />
                    {screen.type === 'detail' && <Text style={[s.brand, { color: c.muted }]}>챌린지 상세</Text>}
                  </View>
                  {screen.type === 'create' && <CreateChallenge c={c} isDark={isDark} customName={`챌린지${nameNumber}`} onboardingPlan={screen.plan}
                    existingTitles={items.map(item => item.title)}
                    onCreate={(title, category, drafts, plan) => create(title, category, drafts, plan, screen.finishOnboarding)}
                    permission={permission} onSettings={openSettings} />}
                  {detail && <ChallengeDetails key={detail.id} c={c} isDark={isDark} challenge={detail}
                    today={today} records={records[detail.id] ?? EMPTY_RECORDS} primary={detail.id === primaryId}
                    onPrimary={() => void makePrimary(detail.id)} onGoal={() => openGoal(detail.id)} onDelete={() => remove(detail)} onPlanChange={updatePlan}
                    permission={permission} onSettings={openSettings} />}
                </Animated.View>
              )}
              {settingsOpen && (
                <View style={[s.detail, { backgroundColor: c.bg, zIndex: 2 }]}>
                  <View style={styles.toolbar}><Button c={c} label="뒤로" icon="chevron-left" onPress={() => setSettingsOpen(false)} /></View>
                  <Settings c={c} themePreference={themePreference} onTheme={value => selectTheme(value, showThemeSaveError)}
                    permission={permission} onPermission={() => refreshPermission(permission !== 'error')}
                    challenges={items} onImported={async () => {
                      try { await load(selectedId ?? undefined); }
                      finally { void syncReminders(); }
                    }}
                    reminderSyncFailed={reminderSyncFailed} onReminderSync={syncReminders}
                    onAdPrivacy={ads.openPrivacyOptions}
                    onPreview={() => setPreviewOnboarding(true)} onSeed={SHOW_DEMO ? seed : undefined} />
                </View>
              )}
              {currentFeedback && <RecordFeedback key={currentFeedback.key} feedback={currentFeedback}
                reduceMotion={reduceMotion} onFinish={clearFeedback} />}
            </View>
            {!!notice && (
              <View style={s.notice}>
                <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: c.ink, flex: 1 }]}>{notice}</Text>
                <Button c={c} label="닫기" onPress={() => setNotice('')} />
              </View>
            )}
            <AdSpace banner={launchVisible ? undefined : ads.banner} width={width} screen={adScreen}
              covered={menuOpen || Boolean(record || goal || pledgePlan)} />
            {menuOpen && (
              <NavigationMenu c={c} activeItems={activeItems} completedItems={completedItems} primaryId={primaryId}
                collapsedSections={collapsedMenuSections}
                onToggleSection={status => setCollapsedMenuSections(current => ({ ...current, [status]: !current[status] }))}
                busy={orderBusy} onMove={(id, steps) => void moveChallenge(id, steps)}
                selectedChallengeId={settingsOpen ? null : screen.type === 'detail' ? screen.id : screen.type === 'calendar' ? calendarSelectedId : null}
                createSelected={!settingsOpen && screen.type === 'create'} dashboardSelected={!settingsOpen && screen.type === 'dashboard'} settingsSelected={settingsOpen}
                onClose={closeMenu} onChallenge={id => openChallengeCalendar(id, false)}
                onCreate={() => { setMenuOpen(false); openCreate(); }}
                onDashboard={() => { setMenuOpen(false); openOverview(); }}
                onSettings={() => { setMenuOpen(false); openSettings(); }} />
            )}
          </>
        )}
        {(goal || record || pledgePlan) && (
          <Modal visible transparent animationType="fade" onRequestClose={() => {
            if (goal) { if (!goalBusy) setGoalId(null); return; }
            if (!recordBusy) { setRecord(null); setPledgeId(null); }
          }}>
            <View style={[s.scrim, { backgroundColor: c.overlay }]}>
              {!goal && <Pressable accessibilityLabel={record ? '기록 창 닫기' : '다짐 창 닫기'} onPress={() => {
                if (!recordBusy) { setRecord(null); setPledgeId(null); }
              }} style={StyleSheet.absoluteFill} />}
              {goal && goalStats && goal.status === 'active' && !goalDayUnrecorded && !reduceMotion &&
                <GoalConfetti key={`${goal.id}:${goal.targetDays}`} />}
              {goal && goalStats ? <Panel c={c} style={s.record}>
                <Text accessibilityRole="header" style={[styles.section, { color: c.ink }]}>
                  {goal.targetDays}일 목표 {goal.status === 'completed' ? '완료' : '도달'}
                </Text>
                <Text style={[styles.title, { color: c.ink }]} accessibilityLiveRegion="polite">
                  {goal.targetDays}일 동안 {goalStats.successful}일을 해냈어요.
                </Text>
                {todayGoalOutcome && <Text style={[styles.bodyText, { color: c.muted }]}>
                  {todayGoalOutcome === 'success' ? '오늘도 해냈어요.' : '오늘을 기록했어요. 내일도 여기서 이어갈 수 있어요.'}
                </Text>}
                {nextGoal && <>
                  <Text style={[styles.caption, { color: c.muted }]}>
                    첫 시작일부터 누적 {nextGoal.targetDays}일 · 목표일 {nextGoal.goalDate}
                    {nextGoal.remainingDays > 0 ? ` · 남은 기간 ${nextGoal.remainingDays}일` : ' · 목표일 지남'}
                  </Text>
                  <Button c={c} label={`${nextGoal.targetDays}일 목표로 이어가기`} icon="chevron-right" tone="primary"
                    disabled={goalBusy} onPress={() => void applyGoal(goal, 'advance')} />
                </>}
                {goalDayUnrecorded && <>
                  <Text style={[styles.caption, { color: c.muted }]}>마지막 날의 기록이 비어 있어요. 오늘이 지나면 미기록으로 집계돼요.</Text>
                  <Button c={c} label="오늘 기록하기" icon="edit" disabled={goalBusy}
                    onPress={() => { setGoalId(null); openTodayRecord(goal.id); }} />
                </>}
                {goal.status !== 'completed' && <Button c={c} label={goalDayUnrecorded ? '기록 없이 마무리' : '여기까지 마무리'} icon="check"
                  disabled={goalBusy} onPress={() => void applyGoal(goal, 'finish')} />}
                {!!goalError && <Text accessibilityLiveRegion="polite" style={{ color: c.danger }}>{goalError}</Text>}
                <Button c={c} label="닫기" disabled={goalBusy} onPress={() => setGoalId(null)} />
              </Panel> : record ? <Panel c={c} style={s.record}>
                <Text accessibilityRole="header" style={[styles.section, { color: c.ink }]}>
                  {recordOutcome ? '기록 수정' : record.date === today ? '오늘의 기록' : '하루 기록'}
                </Text>
                <Text style={[styles.caption, { color: c.muted }]}>{items.find(item => item.id === record.id)?.title}</Text>
                {record.date !== today && <Text style={[styles.caption, { color: c.muted }]}>{record.date}</Text>}
                <Text style={[styles.bodyText, { color: c.ink }]}>어떤 하루였나요?</Text>
                <View style={styles.row}>
                  <Button c={c} label="해냈어요" icon="check" pressed={recordOutcome === 'success'}
                    tone={recordOutcome === 'success' ? 'primary' : 'outline'} style={s.recordOption} disabled={recordBusy} onPress={() => storeRecord('success')} />
                  <Button c={c} label="어려웠어요" icon="minus-circle" pressed={recordOutcome === 'failure'}
                    tone={recordOutcome === 'failure' ? 'primary' : 'outline'} style={s.recordOption} disabled={recordBusy} onPress={() => storeRecord('failure')} />
                </View>
                {recordOutcome ? <Button c={c} label="선택 취소" disabled={recordBusy} onPress={() => storeRecord(null)} />
                  : <Button c={c} label="나중에 기록" disabled={recordBusy} onPress={() => setRecord(null)} />}
              </Panel> : pledgePlan && <WarmPanel c={c} style={s.record}>
                <Text accessibilityRole="header" style={[styles.section, { color: c.ink }]}>내 다짐</Text>
                {!!pledgePlan.reason && <Text style={[styles.caption, { color: c.muted }]}>{pledgePlan.reason}</Text>}
                <Text style={[styles.bodyText, { color: c.ink }]}>{pledgePlan.response}</Text>
                <Button c={c} label="닫기" tone="primary" onPress={() => setPledgeId(null)} />
              </WarmPanel>}
            </View>
          </Modal>
        )}
      </View>
    </SafeAreaView>
  );

  return (
    <View style={s.safe}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <BlurTargetView ref={launchBlurTarget} style={s.safe}>{content}</BlurTargetView>
      {launchVisible && launchThemeReady && <SplashOverlay ready={initialLoadFinished && width > 0}
        reduceMotion={reduceMotion} blurTarget={launchBlurTarget} dark={isDark} onFinish={finishLaunch} />}
    </View>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1 },
  calendarLayer: { flex: 1, minHeight: 0, gap: 8 },
  screenBody: { flex: 1, minHeight: 0, overflow: 'hidden' },
  brand: { fontSize: 14, fontWeight: '800', letterSpacing: 1.7 },
  home: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  calendarNavigation: { flexDirection: 'row', gap: 12, paddingHorizontal: CHIP_ROW_INSET },
  calendarTabs: { flex: 1, minWidth: 0, flexDirection: 'row', borderRadius: 15 },
  calendarTab: { flex: 1, minWidth: 0, minHeight: 48, padding: 3 },
  calendarTabFace: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 12, paddingHorizontal: 2 },
  overviewButton: { width: 80, paddingHorizontal: 4, gap: 3, borderRadius: 12 },
  nav: { flexDirection: 'row', alignItems: 'center', gap: CHIP_CONTROL_GAP, paddingHorizontal: CHIP_ROW_INSET, marginBottom: 4 },
  chip: { flex: 1, borderWidth: 1, borderRadius: 14, paddingHorizontal: 6, gap: 3,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  chipStar: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  chipWithHandle: { paddingRight: 34 },
  chipHandle: { position: 'absolute', top: 0, bottom: 0, right: 0, width: 34, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, justifyContent: 'center', padding: 18, gap: 14 },
  empty: { padding: 22, gap: 18 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  detail: { ...StyleSheet.absoluteFill, zIndex: 1 },
  scrim: { flex: 1, justifyContent: 'center', padding: 16 },
  record: { alignSelf: 'center', width: '100%', maxWidth: 420, padding: 20 },
  recordOption: { flex: 1, minWidth: 0 },
});
