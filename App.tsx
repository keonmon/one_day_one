import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BlurTargetView } from 'expo-blur';
import { ActivityIndicator, Animated, Platform, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { getOnboardingComplete, getOnboardingDraft, getThemePreference, setOnboardingComplete } from './src/data/database';
import { canEditChallengeDate, canRecordChallengeToday, challengeStats, dayNumber, localDateKey, nextChallengeTarget,
  type Challenge, type ChallengePlan, type DayRecord,
} from './src/domain/challenge';
import { useAppNavigation } from './src/hooks/useAppNavigation';
import { useChallengeData } from './src/hooks/useChallengeData';
import { useReminderLifecycle } from './src/hooks/useReminderLifecycle';
import { useAdMob } from './src/services/adMob';
import { AdSpace } from './src/components/AdSpace';
import { CalendarScreen } from './src/components/CalendarScreen';
import { ChallengeDialogs } from './src/components/ChallengeDialogs';
import { ChallengeDetails, CreateChallenge, defaultReminderDraft, type ReminderDraft } from './src/components/ChallengeForms';
import { NavigationMenu } from './src/components/NavigationMenu';
import { Onboarding } from './src/components/Onboarding';
import { onboardingTitle, type OnboardingPlan } from './src/content/onboarding';
import { OverviewDashboard } from './src/components/OverviewDashboard';
import { useWebInert } from './src/components/Pager';
import { RecordFeedback, type SavedRecordFeedback } from './src/components/RecordFeedback';
import { Settings } from './src/components/Settings';
import { SplashOverlay } from './src/components/SplashOverlay';
import { ActionPressable, Button, styles, ThemeToggle } from './src/components/ui';
import { useReducedMotion } from './src/components/useReducedMotion';
import { useThemeTransition } from './src/components/useThemeTransition';

const EMPTY_RECORDS: DayRecord[] = [];
const SHOW_DEMO = __DEV__ || (Platform.OS === 'web' && Boolean(process.env.EXPO_PUBLIC_PREVIEW_ID));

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
  const [onboardingDraft, setOnboardingDraft] = useState<OnboardingPlan>();
  const [goalId, setGoalId] = useState<number | null>(null);
  const [goalBusy, setGoalBusy] = useState(false);
  const [goalError, setGoalError] = useState('');
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  const [width, setWidth] = useState(0);
  const [notice, setNotice] = useState('');
  const [record, setRecord] = useState<{ id: number; date: string; todayOnly?: boolean } | null>(null);
  const [pledgeId, setPledgeId] = useState<number | null>(null);
  const [savedFeedback, setSavedFeedback] = useState<SavedRecordFeedback | null>(null);
  const [recordBusy, setRecordBusy] = useState(false);
  const goalLock = useRef(false);
  const recordLock = useRef(false);
  const feedbackKey = useRef(0);

  const data = useChallengeData(setNotice, goalLock);
  const { items, records, primaryId, orderBusy, activeItems, completedItems, load: loadChallenges,
    makePrimary, moveChallenge, addChallenge, saveDay, deleteChallenge, updatePlan, saveGoal, seedDemoData } = data;
  const { today, setToday, permission, reminderSyncFailed, reminderScheduleFailures, refreshPermission, syncReminders } = useReminderLifecycle();
  const resumeOnboarding = items.length ? undefined : onboardingDraft;
  const navigation = useAppNavigation({ items, activeItems, completedItems, width, resumeOnboarding, onOpenSettings: refreshPermission });
  const { screen, menuOpen, settingsOpen, previewOnboarding, calendarSelectedId, selectedId, fromDashboard,
    dashboardCalendar, calendarHidden, dashboardHidden, translate, closeGesture, collapsedMenuSections, period, dashboardStatus,
    setMenuOpen, setSettingsOpen, setPreviewOnboarding, setCollapsedMenuSections, setPeriod, setDashboardStatus,
    selectLoadedChallenge, showCalendar, goBack, goHome, closeMenu, openDetails, showCreate, openCreate, openOverview,
    openChallengeCalendar, openSettings } = navigation;

  const load = useCallback(async (preferred?: number) => {
    selectLoadedChallenge(await loadChallenges(preferred));
  }, [loadChallenges, selectLoadedChallenge]);

  const ads = useAdMob(onboarded === true && !previewOnboarding);
  const reduceMotion = useReducedMotion();
  const { isDark, targetPalette, palette: c, preference: themePreference, restoreTheme, selectTheme, toggleTheme } = useThemeTransition(reduceMotion);
  const showThemeSaveError = () => setNotice('화면 모드를 저장하지 못했어요.');
  const detail = screen.type === 'detail' ? items.find(item => item.id === screen.id) : undefined;
  const goal = items.find(item => item.id === goalId);
  const recordOutcome = record && records[record.id]?.find(day => day.date === record.date)?.outcome;
  const pledgePlan = items.find(item => item.id === pledgeId)?.plan;
  const adScreen = settingsOpen ? 'settings' : screen.type;
  const currentFeedback = !calendarHidden && !menuOpen && savedFeedback?.challengeId === calendarSelectedId ? savedFeedback : null;
  const dashboardInert = useWebInert(dashboardHidden);
  const detailsInert = useWebInert(settingsOpen);

  const clearFeedback = useCallback((key: number) => {
    setSavedFeedback(current => current?.key === key ? null : current);
  }, []);
  useEffect(() => {
    if (savedFeedback && !currentFeedback) clearFeedback(savedFeedback.key);
  }, [savedFeedback, currentFeedback, clearFeedback]);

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

  const openRecord = useCallback((id: number, date: string) => {
    const challenge = items.find(item => item.id === id);
    if (challenge && canEditChallengeDate(challenge, date)) setRecord({ id, date });
  }, [items]);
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

  async function storeRecord(outcome: DayRecord['outcome'] | null) {
    if (!record || recordLock.current) return;
    const now = localDateKey();
    const challenge = items.find(item => item.id === record.id);
    if (!challenge) { setRecord(null); return; }
    if (!canEditChallengeDate(challenge, record.date, now) || (record.todayOnly && record.date !== now)) {
      setToday(now);
      setRecord(null);
      setNotice('이 날짜의 기록은 변경할 수 없어요. 캘린더에서 수정 가능한 날짜를 골라 주세요.');
      return;
    }
    if (outcome === null && !recordOutcome) return;
    if (outcome === recordOutcome) { setRecord(null); return; }
    const isToday = record.date === now;
    recordLock.current = true;
    setRecordBusy(true);
    try {
      const updatedRecords = await saveDay(record.id, record.date, outcome);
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
    const id = await addChallenge(title, category, drafts, plan, finishOnboarding);
    await load(id).catch(() => setNotice('챌린지는 저장됐지만 화면을 갱신하지 못했어요. 앱을 다시 열어 주세요.'));
    if (finishOnboarding) {
      setOnboardingDraft(undefined);
      setOnboarded(true);
    }
    showCalendar(true);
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
  async function remove(challenge: Challenge) {
    await deleteChallenge(challenge.id);
    await load().catch(() => setNotice('챌린지는 삭제됐어요. 앱을 다시 열어 목록을 갱신해 주세요.'));
    showCalendar();
    if (!await syncReminders()) setNotice('챌린지는 삭제됐어요. 설정에서 알림 정리를 다시 시도해 주세요.');
  }
  async function applyGoal(challenge: Challenge, action: 'finish' | 'advance') {
    if (goalLock.current || dayNumber(challenge.startDate, localDateKey()) < challenge.targetDays) return;
    const target = action === 'advance' ? nextChallengeTarget(challenge.targetDays) : undefined;
    if (action === 'advance' && !target) return;
    const preferred = screen.type === 'calendar' || challenge.id === calendarSelectedId ? challenge.id : calendarSelectedId ?? undefined;
    goalLock.current = true;
    setGoalBusy(true);
    setGoalError('');
    try {
      await saveGoal(challenge.id, target ?? undefined);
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
              <CalendarScreen c={c} targetPalette={targetPalette} width={width} today={today} reduceMotion={reduceMotion}
                data={data} navigation={navigation} resumeOnboarding={resumeOnboarding} currentFeedback={currentFeedback}
                openRecord={openRecord} openTodayRecord={openTodayRecord} openGoal={openGoal} openPlan={openPlan} />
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
                    reminderScheduleFailures={reminderScheduleFailures} onReminderSync={syncReminders}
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
                    reminderSyncFailed={reminderSyncFailed} reminderFailureCount={reminderScheduleFailures.length} onReminderSync={syncReminders}
                    onAdPrivacy={ads.openPrivacyOptions} onAdRetry={ads.retryInitialization}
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
        <ChallengeDialogs c={c} today={today} items={items} records={records} goal={goal} goalBusy={goalBusy} goalError={goalError}
          record={record} recordBusy={recordBusy} recordOutcome={recordOutcome} pledgePlan={pledgePlan} reduceMotion={reduceMotion}
          closeGoal={() => setGoalId(null)} closeRecord={() => setRecord(null)} closePledge={() => setPledgeId(null)}
          openTodayRecord={openTodayRecord} applyGoal={applyGoal} storeRecord={storeRecord} />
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
  screenBody: { flex: 1, minHeight: 0, overflow: 'hidden' },
  brand: { fontSize: 14, fontWeight: '800', letterSpacing: 1.7 },
  home: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, justifyContent: 'center', padding: 18, gap: 14 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  detail: { ...StyleSheet.absoluteFill, zIndex: 1 },
});
