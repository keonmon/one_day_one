import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, AppState, BackHandler, Modal, PanResponder, Platform,
  Pressable, StatusBar, StyleSheet, Text, View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  completeChallenge, createChallenge, deleteChallenge, getChallengeOrder, getOnboardingComplete, getPrimaryChallengeId, listAllRecords,
  listChallengeReminders, listChallenges, listRecords, saveRecord, seedDemoData,
  setChallengeOrder, setChallengePlan, setOnboardingComplete, setPrimaryChallengeId, setTarget,
} from './src/data/database';
import { canEditDate, canRecordChallengeToday, dayNumber, localDateKey, type Challenge, type ChallengePlan, type DashboardPeriod, type DayRecord } from './src/domain/challenge';
import { cancelChallengeReminders, getReminderPermission, openReminderPermission, scheduleDailyReminder } from './src/services/reminders';
import type { ReminderPermission } from './src/services/reminderPermission';
import { useAdMob } from './src/services/adMob';
import { AdSpace } from './src/components/AdSpace';
import { ChallengeCalendar } from './src/components/ChallengeCalendar';
import { ChallengeDetails, CreateChallenge, type ReminderDraft } from './src/components/ChallengeForms';
import { NavigationMenu } from './src/components/NavigationMenu';
import { Onboarding } from './src/components/Onboarding';
import type { OnboardingPlan } from './src/content/onboarding';
import { OverviewDashboard, type DashboardStatus } from './src/components/OverviewDashboard';
import { Pager, type PagerHandle } from './src/components/Pager';
import { canReorderChallenges, ReorderableChallenges } from './src/components/ReorderableChallenges';
import { Settings } from './src/components/Settings';
import { ActionPressable, AddChallengeButton, Button, dark, light, Panel, styles, ThemeToggle, WarmPanel } from './src/components/ui';

type Screen = { type: 'calendar' | 'create' | 'dashboard' } | { type: 'detail'; id: number; fromDashboard: boolean };
const CALENDAR: Screen = { type: 'calendar' };
const EMPTY_RECORDS: DayRecord[] = [];
const SHOW_DEMO = __DEV__ || (Platform.OS === 'web' && Boolean(process.env.EXPO_PUBLIC_PREVIEW_ID));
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
  const [screen, setScreen] = useState<Screen>(CALENDAR);
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsedMenuSections, setCollapsedMenuSections] = useState({ active: false, completed: true });
  const [createPlan, setCreatePlan] = useState<OnboardingPlan>();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [previewOnboarding, setPreviewOnboarding] = useState(false);
  const [permission, setPermission] = useState<ReminderPermission>('checking');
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
  const [isDark, setIsDark] = useState(false);
  const [width, setWidth] = useState(0);
  const [today, setToday] = useState(localDateKey);
  const [notice, setNotice] = useState('');
  const [record, setRecord] = useState<{ id: number; date: string; todayOnly?: boolean } | null>(null);
  const [pledge, setPledge] = useState<{ id: number; outcome?: DayRecord['outcome'] } | null>(null);
  const [recordBusy, setRecordBusy] = useState(false);
  const orderLock = useRef(false);
  const goalLock = useRef(false);
  const permissionRequest = useRef(0);
  const recordLock = useRef(false);
  const navigation = useRef(false);
  const pager = useRef<PagerHandle>(null);
  const translate = useRef(new Animated.Value(0)).current;
  const ads = useAdMob(onboarded === true && !previewOnboarding);
  const c = isDark ? dark : light;
  const detail = screen.type === 'detail' ? items.find(item => item.id === screen.id) : undefined;
  const goal = items.find(item => item.id === goalId);
  const pledgePlan = items.find(item => item.id === pledge?.id)?.plan;
  const pledgeCaption = pledge?.outcome === 'success' ? '다음에도 이 계획을 꺼내 봐요.'
    : pledge?.outcome === 'failure' ? '내일, 같은 순간에 다시 한 번 해봐요.' : pledgePlan?.reason;
  const fromDashboard = screen.type === 'detail' && screen.fromDashboard;
  const activeItems = useMemo(() => items.filter(item => item.status === 'active'), [items]);
  const completedItems = useMemo(() => items.filter(item => item.status === 'completed'), [items]);
  const calendarItems = calendarStatus === 'active' ? activeItems : completedItems;
  const selectedIndex = Math.max(0, calendarItems.findIndex(item => item.id === selectedId));
  const calendarSelectedId = calendarItems[selectedIndex]?.id ?? null;
  const canReorderCalendar = canReorderChallenges(calendarItems, primaryId);

  const load = useCallback(async (preferred?: number) => {
    const [challenges, allRecords, savedPrimary, order] = await Promise.all([
      listChallenges(), listAllRecords(), getPrimaryChallengeId(), getChallengeOrder(),
    ]);
    const primary = challenges.find(item => item.id === savedPrimary) ?? challenges[0];
    const selected = challenges.find(item => item.id === preferred) ?? primary;
    setItems(sortChallenges(challenges, order, primary?.id ?? null));
    setRecords(allRecords);
    setPrimaryId(primary?.id ?? null);
    setSelectedId(selected?.id ?? null);
    setCalendarStatus(selected?.status ?? 'active');
  }, []);

  const initialize = useCallback(() => {
    setNotice('');
    Promise.all([load(), getOnboardingComplete()])
      .then(([, completed]) => setOnboarded(completed))
      .catch(() => setNotice('저장된 데이터를 불러오지 못했어요.'));
  }, [load]);
  useEffect(initialize, [initialize]);
  const refreshPermission = useCallback(async (request = false) => {
    const generation = ++permissionRequest.current;
    try {
      const value = await (request ? openReminderPermission() : getReminderPermission());
      if (generation === permissionRequest.current) setPermission(value);
    } catch {
      if (generation === permissionRequest.current) setPermission('error');
    }
  }, []);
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
      if (state === 'active') { updateDate(); void refreshPermission(); }
      else clearTimeout(timer);
    });
    return () => { subscription.remove(); clearTimeout(timer); };
  }, [refreshPermission]);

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
  const openCreate = () => {
    setCreatePlan(undefined);
    translate.setValue(0);
    setSettingsOpen(false);
    setDashboardCalendar(false);
    setScreen({ type: 'create' });
  };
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
    if (orderLock.current) return;
    orderLock.current = true;
    try {
      const next = sortChallenges(items, items.map(item => item.id), id);
      await setPrimaryChallengeId(id, next.map(item => item.id));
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
  const openPlan = useCallback((id: number) => setPledge({ id }), []);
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

  async function storeRecord(outcome: DayRecord['outcome']) {
    if (!record || recordLock.current) return;
    const now = localDateKey();
    if (!canEditDate(record.date, now) || (record.todayOnly && record.date !== now)) {
      setToday(now);
      setRecord(null);
      setNotice('새로운 하루가 시작됐어요. 기록할 날을 캘린더에서 다시 골라 주세요.');
      return;
    }
    recordLock.current = true;
    setRecordBusy(true);
    const firstTodayRecord = record.date === now && !records[record.id]?.some(day => day.date === now);
    try {
      await saveRecord(record.id, record.date, outcome);
      const updated = await listRecords(record.id);
      setRecords(data => ({ ...data, [record.id]: updated }));
      setRecord(null);
      if (firstTodayRecord && items.some(item => item.id === record.id && item.plan)) {
        setPledge({ id: record.id, outcome });
      }
    } catch {
      setRecord(null);
      setNotice('기록을 저장하지 못했어요.');
    } finally { recordLock.current = false; setRecordBusy(false); }
  }

  async function create(title: string, category: string, drafts: ReminderDraft[], plan?: ChallengePlan) {
    if (items.some(item => item.title.trim().toLowerCase() === title.toLowerCase())) {
      throw new Error('이미 사용 중인 챌린지 이름이에요.');
    }
    const id = await createChallenge(title, category, localDateKey(), drafts, plan);
    await load(id);
    setScreen(CALENDAR);
    if (Platform.OS === 'web' || drafts.length === 0) return;
    try {
      const reminders = await listChallengeReminders(id);
      for (const reminder of reminders) {
        if (!await scheduleDailyReminder(id, reminder.id, title, reminder.time, reminder.message)) {
          setNotice('챌린지는 저장됐어요. 알림을 받으려면 기기에서 알림을 허용해 주세요.');
          break;
        }
      }
    } catch { setNotice('챌린지는 저장됐지만 기기 알림을 예약하지 못했어요.'); }
  }
  async function updatePlan(id: number, plan?: ChallengePlan) {
    await setChallengePlan(id, plan);
    setItems(current => current.map(item => item.id === id ? { ...item, plan } : item));
  }
  async function remove(challenge: Challenge) {
    await cancelChallengeReminders(challenge.id, challenge.title);
    await deleteChallenge(challenge.id);
    await load();
    setScreen(CALENDAR);
  }
  async function applyGoal(challenge: Challenge, action: 'finish' | 'advance') {
    if (goalLock.current || dayNumber(challenge.startDate, localDateKey()) < challenge.targetDays) return;
    if (action === 'advance' && challenge.targetDays === 90) return;
    const followChallenge = screen.type === 'calendar' || challenge.id === calendarSelectedId;
    goalLock.current = true;
    setGoalBusy(true);
    setGoalError('');
    try {
      if (action === 'finish') {
        await cancelChallengeReminders(challenge.id, challenge.title);
        await completeChallenge(challenge.id);
        setItems(all => all.map(item => item.id === challenge.id ? { ...item, status: 'completed' } : item));
        if (followChallenge) {
          setSelectedId(challenge.id);
          setCalendarStatus('completed');
        }
      } else {
        const target = challenge.targetDays === 30 ? 60 : 90;
        await setTarget(challenge.id, target);
        setItems(all => all.map(item => item.id === challenge.id ? { ...item, targetDays: target, status: 'active' } : item));
        if (followChallenge) {
          setSelectedId(challenge.id);
          setCalendarStatus('active');
        }
        if (permission === 'granted' && dayNumber(challenge.startDate, localDateKey()) <= target) {
          try {
            const reminders = await listChallengeReminders(challenge.id);
            for (const reminder of reminders.filter(row => row.enabled)) {
              await scheduleDailyReminder(challenge.id, reminder.id, challenge.title, reminder.time, reminder.message);
            }
          } catch { setNotice('다음 목표는 시작됐어요. 상세에서 알림 예약을 확인해 주세요.'); }
        }
      }
      setGoalId(null);
    } catch { setGoalError('목표를 저장하지 못했어요. 다시 시도해 주세요.'); }
    finally { goalLock.current = false; setGoalBusy(false); }
  }
  async function seed() {
    await seedDemoData(localDateKey());
    await load(selectedId ?? undefined);
  }

  let nameNumber = 1;
  while (items.some(item => item.title === `챌린지${nameNumber}`)) nameNumber++;

  return (
    <SafeAreaView style={[s.safe, { backgroundColor: c.bg }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <View style={styles.frame} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
        {onboarded === null ? (
          <View style={s.center}>
            {notice ? <><Text style={{ color: c.ink }}>{notice}</Text><Button c={c} label="다시 시도" onPress={initialize} /></>
              : <ActivityIndicator color={c.accent} />}
          </View>
        ) : !onboarded || previewOnboarding ? (
          width > 0 && <Onboarding c={c} width={width} preview={previewOnboarding} onFinish={async plan => {
            if (previewOnboarding) {
              setPreviewOnboarding(false);
              if (!plan) return;
            } else await setOnboardingComplete();
            if (plan) {
              openCreate();
              setCreatePlan(plan);
            }
            setOnboarded(true);
          }} />
        ) : (
          <>
            <View style={styles.toolbar}>
              <Button c={c} label="" icon="☰" accessibilityLabel="메뉴 열기" onPress={() => setMenuOpen(true)} />
              <ActionPressable accessibilityRole="button" accessibilityLabel="ONE DAY ONE 홈" onPress={goHome} style={s.home}>
                <Text numberOfLines={1} style={[s.brand, { color: c.ink }]}>ONE DAY ONE</Text>
              </ActionPressable>
              <ThemeToggle c={c} isDark={isDark} onPress={() => setIsDark(value => !value)} />
            </View>
            <View style={s.screenBody}>
              <View style={s.calendarLayer} pointerEvents={screen.type === 'calendar' && !settingsOpen ? 'auto' : 'none'}
                aria-hidden={screen.type !== 'calendar' || settingsOpen}
                accessibilityElementsHidden={screen.type !== 'calendar' || settingsOpen} importantForAccessibility={screen.type === 'calendar' && !settingsOpen ? 'auto' : 'no-hide-descendants'}>
                {dashboardCalendar && <View style={s.calendarBack}>
                  <Button c={c} label="한눈에 보기로" icon="‹" style={s.calendarBackButton} onPress={goBack} />
                </View>}
                <View accessibilityRole="tablist" accessibilityLabel="챌린지 상태" style={[s.calendarTabs, { backgroundColor: c.soft, borderColor: c.line }]}>
                  {CALENDAR_TABS.map(({ status, label }) => {
                    const selected = status === calendarStatus;
                    return (
                      <ActionPressable key={status} accessibilityRole="tab" aria-selected={selected}
                        onPress={() => switchCalendarTab(status)} style={[s.calendarTab, selected && { backgroundColor: c.surface }]}>
                        <Text style={[styles.buttonText, { color: selected ? c.accent : c.muted }]}>{label}</Text>
                      </ActionPressable>
                    );
                  })}
                </View>
                {calendarItems.length > 0 ? (
                  <>
                    <View style={s.nav}>
                      <ReorderableChallenges key={calendarStatus} c={c} items={calendarItems} primaryId={primaryId}
                        horizontal step={width >= 376 ? 113 : 105}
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
                              {item.id === primaryId && <Text style={{ color }}>✦</Text>}
                              <Text numberOfLines={1} style={[styles.buttonText, { color }]}>{item.title}</Text>
                              {showHandle && <View pointerEvents="none" style={s.chipHandle}>
                                <Text accessible={false} style={{ color, fontSize: 16 }}>≡</Text>
                              </View>}
                            </ActionPressable>
                          );
                        }} />
                      {calendarEditing && <Button c={c} label="" icon="✓" accessibilityLabel="캘린더 순서 편집 완료" onPress={() => setCalendarEditing(false)} />}
                    </View>
                    {width > 0 && <Pager key={calendarItems.map(item => item.id).join(',')} ref={pager} width={width} initialIndex={selectedIndex}
                      scrollEnabled={!calendarEditing}
                      onPage={index => setSelectedId(calendarItems[index].id)}>
                      {calendarItems.map(item => (
                        <ChallengeCalendar key={item.id} c={c} challenge={item} records={records[item.id] ?? EMPTY_RECORDS}
                          today={today} primary={item.id === primaryId} onPrimary={makePrimary} onDetails={openDetails} onRecord={openRecord}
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
                        {calendarStatus === 'completed' ? '마무리한 챌린지와 기록은 이곳에서 다시 볼 수 있어요.' : '이어가고 싶은 변화가 있나요? 오늘 할 수 있는 만큼부터 시작해 봐요.'}
                      </Text>
                      {calendarStatus === 'active' && <Button c={c} label={items.length ? '새 챌린지 만들기' : '첫 챌린지 만들기'}
                        icon="+" tone="primary" onPress={openCreate} />}
                    </WarmPanel>
                  </View>
                )}
              </View>
              {(screen.type === 'dashboard' || dashboardCalendar || fromDashboard) && (
                <Animated.View style={[s.detail, {
                  backgroundColor: c.bg, opacity: screen.type === 'dashboard' ? 1 : 0, transform: [{ translateX: translate }],
                }]} pointerEvents={screen.type === 'dashboard' && !settingsOpen ? 'auto' : 'none'}
                  aria-hidden={screen.type !== 'dashboard' || settingsOpen}
                  accessibilityElementsHidden={screen.type !== 'dashboard' || settingsOpen}
                  importantForAccessibility={screen.type === 'dashboard' && !settingsOpen ? 'auto' : 'no-hide-descendants'}
                  {...(screen.type === 'dashboard' ? closeGesture.panHandlers : undefined)}>
                  <View style={styles.toolbar}>
                    <Button c={c} icon="‹" label="캘린더" onPress={goBack} />
                  </View>
                  <OverviewDashboard c={c} items={items} records={records} today={today} primaryId={primaryId}
                    period={period} onPeriod={setPeriod} onDetails={id => openDetails(id, true)}
                    status={dashboardStatus} onStatus={setDashboardStatus}
                    onChallenge={id => openChallengeCalendar(id, true)} onCreate={openCreate} />
                </Animated.View>
              )}
              {(screen.type === 'detail' || screen.type === 'create') && (
                <Animated.View style={[s.detail, { backgroundColor: c.bg, transform: [{ translateX: translate }] }]}
                  pointerEvents={settingsOpen ? 'none' : 'auto'} accessibilityElementsHidden={settingsOpen}
                  importantForAccessibility={settingsOpen ? 'no-hide-descendants' : 'auto'} {...closeGesture.panHandlers}>
                  <View style={styles.toolbar}>
                    <Button c={c} icon="‹" label={fromDashboard ? '한눈에 보기' : '캘린더'} onPress={goBack} />
                    {screen.type === 'detail' && <Text style={[s.brand, { color: c.muted }]}>챌린지 상세</Text>}
                  </View>
                  {screen.type === 'create' && <CreateChallenge c={c} isDark={isDark} customName={`챌린지${nameNumber}`} onboardingPlan={createPlan} onCreate={create}
                    permission={permission} onSettings={openSettings} />}
                  {detail && <ChallengeDetails key={detail.id} c={c} isDark={isDark} challenge={detail}
                    today={today} records={records[detail.id] ?? EMPTY_RECORDS} primary={detail.id === primaryId}
                    onPrimary={() => void makePrimary(detail.id)} onGoal={() => openGoal(detail.id)} onDelete={() => remove(detail)} onPlanChange={updatePlan}
                    permission={permission} onSettings={openSettings} />}
                </Animated.View>
              )}
              {settingsOpen && (
                <View style={[s.detail, { backgroundColor: c.bg, zIndex: 2 }]}>
                  <View style={styles.toolbar}><Button c={c} label="뒤로" icon="‹" onPress={() => setSettingsOpen(false)} /></View>
                  <Settings c={c} permission={permission} onPermission={() => refreshPermission(permission !== 'error')}
                    onAdPrivacy={ads.openPrivacyOptions}
                    onPreview={() => setPreviewOnboarding(true)} onSeed={SHOW_DEMO ? seed : undefined} />
                </View>
              )}
            </View>
            {!!notice && (
              <View style={s.notice}>
                <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: c.ink, flex: 1 }]}>{notice}</Text>
                <Button c={c} label="닫기" onPress={() => setNotice('')} />
              </View>
            )}
            <View style={s.footer}>
              <AdSpace c={c} banner={ads.banner} diagnostic={ads.diagnostic} />
            </View>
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
            {goal && (
              <Modal visible transparent animationType="fade" onRequestClose={() => { if (!goalBusy) setGoalId(null); }}>
                <View style={[s.scrim, { backgroundColor: c.overlay }]}>
                  <Panel c={c} style={s.record}>
                    <Text style={[styles.section, { color: c.ink }]}>{goal.targetDays}일 목표 {goal.status === 'completed' ? '완료' : '도달'}</Text>
                    <Text style={[styles.bodyText, { color: c.muted }]}>{goal.title}을 이어온 시간은 모두 기록에 남아요. 다음 걸음은 편한 때에 골라도 좋아요.</Text>
                    {goal.targetDays < 90 && <Button c={c} label={`${goal.targetDays + 30}일에 도전`} icon="›" tone="primary"
                      disabled={goalBusy} onPress={() => void applyGoal(goal, 'advance')} />}
                    {goal.status !== 'completed' && <Button c={c} label="여기까지 마무리" icon="✓"
                      disabled={goalBusy} onPress={() => void applyGoal(goal, 'finish')} />}
                    {!!goalError && <Text style={{ color: c.danger }}>{goalError}</Text>}
                    <Button c={c} label="닫기" disabled={goalBusy} onPress={() => setGoalId(null)} />
                  </Panel>
                </View>
              </Modal>
            )}
          </>
        )}
        {(record || (pledge && pledgePlan)) && (
          <Modal visible transparent animationType="fade" onRequestClose={() => {
            if (!recordBusy) { setRecord(null); setPledge(null); }
          }}>
            <View style={[s.scrim, { backgroundColor: c.overlay }]}>
              <Pressable accessibilityLabel={record ? '기록 창 닫기' : '다짐 창 닫기'} onPress={() => {
                if (!recordBusy) { setRecord(null); setPledge(null); }
              }} style={StyleSheet.absoluteFill} />
              {record ? <Panel c={c} style={s.record}>
                <Text style={[styles.section, { color: c.ink }]}>{record.date === today ? '오늘의 기록' : record.date}</Text>
                <Text style={[styles.caption, { color: c.muted }]}>{items.find(item => item.id === record.id)?.title}</Text>
                <Text style={[styles.bodyText, { color: c.ink }]}>어떤 하루였나요?</Text>
                <View style={styles.row}>
                  <Button c={c} label="해냈어요" accessibilityLabel="해냈어요, 성공 기록" icon="✓" tone="primary" style={{ flex: 1 }} disabled={recordBusy} onPress={() => storeRecord('success')} />
                  <Button c={c} label="어려웠어요" accessibilityLabel="어려웠어요, 실패 기록" icon="·" style={{ flex: 1 }} disabled={recordBusy} onPress={() => storeRecord('failure')} />
                </View>
                <Button c={c} label="나중에 기록" disabled={recordBusy} onPress={() => setRecord(null)} />
              </Panel> : pledge && pledgePlan && <WarmPanel c={c} style={s.record}>
                <Text accessibilityRole="header" style={[styles.section, { color: c.ink }]}>
                  {pledge.outcome === 'success' ? '오늘의 한 걸음을 남겼어요' : pledge.outcome === 'failure' ? '어려웠던 하루도 남겼어요' : '내 다짐'}
                </Text>
                {!!pledgeCaption && <Text style={[styles.caption, { color: c.muted }]}>{pledgeCaption}</Text>}
                <Text style={[styles.bodyText, { color: c.ink }]}>{pledgePlan.response}</Text>
                <Button c={c} label="닫기" tone="primary" onPress={() => setPledge(null)} />
              </WarmPanel>}
            </View>
          </Modal>
        )}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1 },
  calendarLayer: { flex: 1, minHeight: 0, gap: 8 },
  screenBody: { flex: 1, minHeight: 0, overflow: 'hidden' },
  brand: { fontSize: 14, fontWeight: '800', letterSpacing: 1.7 },
  home: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  calendarTabs: { marginHorizontal: 16, flexDirection: 'row', gap: 4, padding: 3, borderRadius: 15, borderWidth: 1 },
  calendarTab: { flex: 1, minHeight: 34, paddingHorizontal: 6, paddingVertical: 5, borderRadius: 11,
    alignItems: 'center', justifyContent: 'center' },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, marginBottom: 4 },
  calendarBack: { paddingHorizontal: 16, alignItems: 'flex-start' },
  calendarBackButton: { minHeight: 34, paddingVertical: 4 },
  chip: { flex: 1, borderWidth: 1, borderRadius: 14, paddingHorizontal: 10, gap: 5,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  chipWithHandle: { paddingRight: 34 },
  chipHandle: { position: 'absolute', top: 0, bottom: 0, right: 0, width: 34, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, justifyContent: 'center', padding: 18, gap: 14 },
  empty: { padding: 22, gap: 18 },
  footer: { paddingTop: 6, paddingBottom: 8 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  detail: { ...StyleSheet.absoluteFill, zIndex: 1 },
  scrim: { flex: 1, justifyContent: 'center', padding: 16 },
  record: { alignSelf: 'center', width: '100%', maxWidth: 420, padding: 20 },
});
