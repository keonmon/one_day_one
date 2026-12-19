import { t } from './src/i18n';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BlurTargetView } from 'expo-blur';
import { ActivityIndicator, BackHandler, Modal, Platform, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  changeTodayPractice, createHabit, deleteHabit, deleteHabitPractice, editHabitPractice, getOnboardingComplete, getThemePreference, seedDemoData,
  setHabitArchived, setHabitColor, setOnboardingComplete,
} from './src/data/database';
import { canRecordToday, isArchived, localDateKey, type DayRecord, type RatePeriod } from './src/domain/challenge';
import { localPracticeTime, type HabitPractice, type PracticeChange } from './src/domain/habitPractice';
import type { TransferHabit } from './src/domain/challengeTransfer';
import { useHabitData } from './src/hooks/useHabitData';
import { useAppLanguage } from './src/hooks/useAppLanguage';
import { useHabitBadgeAwards } from './src/hooks/useHabitBadgeAwards';
import { useReminderLifecycle } from './src/hooks/useReminderLifecycle';
import { useAdMob } from './src/services/adMob';
import { AdSpace } from './src/components/AdSpace';
import { HabitPager } from './src/components/HabitPager';
import { HabitCalendar, PRACTICE_SCROLL_TIMEOUT_MS } from './src/components/HabitCalendar';
import { HabitDetails } from './src/components/HabitDetails';
import { HabitPracticeCancelDialog, HabitPracticeEditor, HabitPracticeTimeline, PRACTICE_EXIT_DELAY_MS, PRACTICE_EXIT_MS,
  type ExitingPractice,
} from './src/components/HabitPracticeLog';
import { HabitHome } from './src/components/HabitHome';
import { HabitBadgeAwardDialog } from './src/components/HabitMilestones';
import { HabitOverview, type HabitStatusFilter } from './src/components/HabitOverview';
import { HabitSetup } from './src/components/HabitSetup';
import { useWebInert } from './src/hooks/useWebInert';
import { RecordFeedback, type SavedRecordFeedback } from './src/components/RecordFeedback';
import { Settings } from './src/components/Settings';
import { SplashOverlay } from './src/components/SplashOverlay';
import { ActionPressable, Button, CONTROL_HEIGHT, Panel, styles, ThemeToggle } from './src/components/ui';
import { useReducedMotion } from './src/components/useReducedMotion';
import { useThemeTransition } from './src/components/useThemeTransition';

type Screen = { type: 'home' | 'archive' | 'stats' | 'practice' | 'create' | 'settings' | 'preview' }
  | { type: 'calendar'; id: number; initialDate?: string; swipeIds?: readonly number[]; firstPracticeHint?: boolean }
  | { type: 'detail'; id: number };
const HOME: Screen = { type: 'home' };
const EMPTY_RECORDS: DayRecord[] = [];
const EMPTY_ENTRIES: HabitPractice[] = [];
const SHOW_DEMO = __DEV__ || (Platform.OS === 'web' && Boolean(process.env.EXPO_PUBLIC_PREVIEW_ID));

export default function App() {
  return <SafeAreaProvider><AppContent /></SafeAreaProvider>;
}

function AppContent() {
  const [routes, setRoutes] = useState<Screen[]>([HOME]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [width, setWidth] = useState(0);
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  const [launchVisible, setLaunchVisible] = useState(true);
  const [themeReady, setThemeReady] = useState(false);
  const [initialLoadFinished, setInitialLoadFinished] = useState(false);
  const [notice, setNotice] = useState('');
  const [remainingOnly, setRemainingOnly] = useState(false);
  const [overviewPeriod, setOverviewPeriod] = useState<RatePeriod>('all');
  const [overviewStatus, setOverviewStatus] = useState<HabitStatusFilter>('all');
  const [feedback, setFeedback] = useState<SavedRecordFeedback>();
  const [practiceEntrance, setPracticeEntrance] = useState<{ id: number; habitId: number; calendar: boolean; timeline: boolean }>();
  const [practiceExits, setPracticeExits] = useState<ExitingPractice[]>([]);
  const [editEntryId, setEditEntryId] = useState<number>();
  const [cancelPractice, setCancelPractice] = useState<{ id: number; date: string }>();
  const feedbackKey = useRef(0);
  const savingPrimary = useRef(false);
  const launchTarget = useRef<React.ComponentRef<typeof View>>(null);
  const launchInert = useWebInert(launchVisible);
  const { habits, active, archived, records, entries, entriesByHabit, entryOrdinals, dateChangesUsed, primaryId, sorts,
    load, updateHabit, updatePractice, removeHabit, makePrimary, changeSort, move } = useHabitData();
  const { language, languagePreference, restoreLanguage, selectLanguage } = useAppLanguage();
  const { today, permission, reminderSyncFailed, reminderScheduleFailures, refreshPermission, syncReminders } = useReminderLifecycle();
  const remainingIds = useMemo(() => new Set(active.filter(habit => canRecordToday(habit, today)
    && !records[habit.id]?.some(record => record.date === today && record.count > 0)).map(habit => habit.id)), [active, records, today]);
  const reduceMotion = useReducedMotion();
  const { isDark, palette: c, preference: themePreference, restoreTheme, selectTheme, toggleTheme } = useThemeTransition(reduceMotion);
  const screen = routes.at(-1) ?? HOME;
  const homeList = screen.type === 'archive' ? 'archive' : 'home';
  const preview = screen.type === 'preview';
  const setup = onboarded === false || preview || screen.type === 'create';
  const selected = 'id' in screen ? habits.find(habit => habit.id === screen.id) : undefined;
  const selectedRecords = selected ? records[selected.id] ?? EMPTY_RECORDS : EMPTY_RECORDS;
  const calendarGroup = selected && isArchived(selected) ? archived : active;
  const swipeIds = screen.type === 'calendar' ? screen.swipeIds : undefined;
  const calendarHabits = useMemo(() => {
    if (!swipeIds) return calendarGroup;
    const byId = new Map(habits.map(habit => [habit.id, habit]));
    return swipeIds.flatMap(id => byId.get(id) ?? []);
  }, [calendarGroup, habits, swipeIds]);
  const editingEntry = editEntryId === undefined ? undefined : entries.find(entry => entry.id === editEntryId);
  const editingHabit = editingEntry && habits.find(habit => habit.id === editingEntry.habitId);
  const ads = useAdMob(onboarded === true && !preview && !launchVisible);
  const { loadBadgeHistory, nextAward, acknowledgeAward } = useHabitBadgeAwards(habits, records, today, onboarded !== null);
  const awardEntryId = !reduceMotion && nextAward && screen.type === 'calendar' && screen.id === nextAward.habit.id
    && practiceEntrance?.habitId === screen.id && practiceEntrance.calendar ? practiceEntrance.id : undefined;
  const badgeAward = launchVisible || setup || menuOpen || editingEntry || cancelPractice || awardEntryId !== undefined
    ? undefined : nextAward;
  const showRecordFeedback = !badgeAward && !(nextAward?.habit.id === feedback?.habitId && feedback?.kind === 'recorded');

  useEffect(() => {
    if (badgeAward) setFeedback(undefined);
  }, [badgeAward]);

  const finishLaunch = useCallback(() => setLaunchVisible(false), []);
  const clearFeedback = useCallback((key: number) => setFeedback(current => current?.key === key ? undefined : current), []);
  const finishCalendarEntrance = useCallback((id: number) => {
    setPracticeEntrance(current => current?.id === id ? { ...current, calendar: false } : current);
  }, []);
  useEffect(() => {
    if (awardEntryId === undefined) return;
    // A virtualized row can stay offscreen when the user interrupts the automatic scroll.
    const timeout = setTimeout(() => finishCalendarEntrance(awardEntryId), PRACTICE_SCROLL_TIMEOUT_MS + 900);
    return () => clearTimeout(timeout);
  }, [awardEntryId, finishCalendarEntrance]);
  const finishTimelineEntrance = useCallback((id: number) => {
    setPracticeEntrance(current => current?.id === id ? { ...current, timeline: false } : current);
  }, []);
  const finishPracticeExit = useCallback((id: number) => {
    setPracticeExits(current => current.filter(item => item.entry.id !== id));
  }, []);

  useEffect(() => {
    if (!practiceExits.length) return;
    // A virtualized row can leave the screen before its animation finishes.
    const scrollTime = practiceExits.some(item => item.scrollBeforeExit) ? PRACTICE_SCROLL_TIMEOUT_MS : 0;
    const expiration = setTimeout(() => setPracticeExits([]), scrollTime + PRACTICE_EXIT_DELAY_MS + PRACTICE_EXIT_MS + 350);
    return () => clearTimeout(expiration);
  }, [practiceExits]);

  const push = (next: Screen) => { setMenuOpen(false); setNotice(''); setFeedback(undefined); setRoutes(current => [...current, next]); };
  const goHome = () => { setMenuOpen(false); setNotice(''); setFeedback(undefined); setRoutes([HOME]); };
  const back = useCallback(() => {
    setNotice('');
    setFeedback(undefined);
    setRoutes(current => current.length > 1 ? current.slice(0, -1) : current);
  }, []);

  useEffect(() => {
    if (onboarded !== null && setup) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (menuOpen) { setMenuOpen(false); return true; }
      if (routes.length > 1) { back(); return true; }
      return false;
    });
    return () => subscription.remove();
  }, [back, menuOpen, onboarded, routes.length, setup]);

  const initialize = useCallback(() => {
    setNotice('');
    const theme = getThemePreference().then(restoreTheme).finally(() => setThemeReady(true));
    void Promise.all([load(), getOnboardingComplete(), theme, loadBadgeHistory(), restoreLanguage()]).then(([, done]) => {
      setOnboarded(done);
    }).catch(() => setNotice(t('저장된 데이터를 불러오지 못했어요.'))).finally(() => setInitialLoadFinished(true));
  }, [load, loadBadgeHistory, restoreTheme, restoreLanguage]);
  useEffect(initialize, [initialize]);
  useEffect(() => { if (onboarded !== null) void syncReminders(); }, [language, onboarded, syncReminders]);

  function applyPracticeChange(result: PracticeChange, scrollBeforeExit = false) {
    if (result.removedId !== undefined) {
      const entry = entries.find(item => item.id === result.removedId);
      if (entry && (!reduceMotion || scrollBeforeExit)) {
        const ordinal = entryOrdinals.get(entry.id) ?? 1;
        setPracticeExits(current => [...current, { entry, ordinal, scrollBeforeExit }]);
      }
      setPracticeEntrance(current => current?.id === result.removedId ? undefined : current);
    }
    updatePractice(result);
  }

  async function record(id: number, date: string, change: 1 | -1) {
    try {
      const result = await changeTodayPractice(id, date, localPracticeTime(new Date()), change);
      if (!result.days.length) return;
      if (result.entry) {
        setPracticeEntrance({ id: result.entry.id, habitId: id, calendar: true, timeline: true });
        if (screen.type === 'calendar' && screen.firstPracticeHint) {
          setRoutes(current => current.map(route => route.type === 'calendar' && route.id === id && route.firstPracticeHint
            ? { ...route, firstPracticeHint: false } : route));
        }
      }
      applyPracticeChange(result, change === -1);
      setFeedback({ key: ++feedbackKey.current, habitId: id, date, count: result.days[0].count,
        kind: change === 1 ? 'recorded' : 'cancelled' });
    } catch (error) { setNotice(error instanceof Error ? error.message : t('기록을 저장하지 못했어요.')); }
  }

  async function create(fields: Pick<TransferHabit, 'title' | 'category' | 'color' | 'reminders'>) {
    if (preview) { back(); return; }
    const startDate = localDateKey();
    const firstPracticeHint = habits.length === 0;
    const id = await createHabit({ ...fields, startDate, archivePeriods: [], records: [] }, !onboarded);
    await load().catch(() => setNotice(t('습관을 저장했어요. 목록을 새로 읽으려면 앱을 다시 열어 주세요.')));
    setOnboarded(true);
    setRoutes([HOME, { type: 'calendar', id, firstPracticeHint }]);
    if (fields.reminders.length && !await syncReminders()) setNotice(t('습관을 저장했어요. 설정에서 알림 예약을 다시 시도해 주세요.'));
  }

  async function exitSetup() {
    if (onboarded !== false) { back(); return; }
    await setOnboardingComplete();
    setOnboarded(true);
    goHome();
  }

  async function archiveHabit(id: number, archive: boolean) {
    const archivePeriods = await setHabitArchived(id, archive);
    updateHabit(id, { archivePeriods });
    setRoutes(archive ? [HOME] : [HOME, { type: 'calendar', id }]);
    setNotice(archive ? t('습관을 보관했어요.') : t('습관을 다시 시작했어요.'));
    if (!await syncReminders()) setNotice(t('습관을 저장했어요. 설정에서 알림 갱신을 다시 시도해 주세요.'));
  }

  async function remove(id: number, wasArchived: boolean) {
    await deleteHabit(id);
    removeHabit(id);
    setRoutes(wasArchived ? [HOME, { type: 'archive' }] : [HOME]);
    if (!await syncReminders()) setNotice(t('습관을 삭제했어요. 설정에서 알림 정리를 다시 시도해 주세요.'));
  }

  async function choosePrimary(id: number) {
    if (savingPrimary.current || id === primaryId) return;
    savingPrimary.current = true;
    setNotice('');
    try { await makePrimary(id); }
    catch { setNotice(t('대표 습관을 저장하지 못했어요. 다시 시도해 주세요.')); }
    finally { savingPrimary.current = false; }
  }

  const template = onboarded === null ? <View style={s.center}>
    {notice ? <><Text style={{ color: c.ink }}>{notice}</Text><Button c={c} label={t('다시 시도')} onPress={initialize} /></> : <ActivityIndicator color={c.accent} />}
  </View> : setup ? <HabitSetup key={preview ? 'preview' : onboarded ? 'create' : 'onboarding'} c={c} isDark={isDark}
    existingTitles={preview ? [] : habits.map(habit => habit.title)} permission={preview ? 'unsupported' : permission}
    onPermission={() => refreshPermission(true)} onCreate={create} onboarding={!onboarded || preview} preview={preview} onExit={exitSetup} />
    : screen.type === 'home' || screen.type === 'archive' ? <HabitHome key={homeList} c={c} isDark={isDark}
      habits={homeList === 'archive' ? archived : active} records={records} today={today}
      sort={sorts[homeList]} onSort={sort => changeSort(homeList, sort)}
      remainingIds={remainingIds} remainingOnly={remainingOnly} onToggleRemaining={() => setRemainingOnly(value => !value)}
      archived={homeList === 'archive'} primaryId={primaryId}
      onOpen={(id, initialDate, swipeIds) => push({ type: 'calendar', id, initialDate, swipeIds })}
      onCreate={() => push({ type: 'create' })} onOpenArchive={() => push({ type: 'archive' })} onMove={move} />
    : screen.type === 'stats' ? <HabitOverview c={c} isDark={isDark} habits={habits} records={records} today={today}
      primaryId={primaryId} sort={sorts.stats} onSort={sort => changeSort('stats', sort)}
      remainingCount={remainingIds.size} onOpenRemaining={() => { setRemainingOnly(true); goHome(); }}
      period={overviewPeriod} onPeriod={setOverviewPeriod} statusFilter={overviewStatus} onStatusFilter={setOverviewStatus}
      onOpen={(id, swipeIds) => push({ type: 'calendar', id, swipeIds })} />
    : screen.type === 'practice' ? <HabitPracticeTimeline c={c} isDark={isDark} habits={habits} entryOrdinals={entryOrdinals}
      entries={entries} exits={practiceExits} today={today} newEntryId={practiceEntrance?.timeline ? practiceEntrance.id : undefined}
      reduceMotion={reduceMotion} onEntered={finishTimelineEntrance} onExited={finishPracticeExit} onEdit={setEditEntryId} />
    : screen.type === 'settings' ? <Settings c={c} themePreference={themePreference} onTheme={value => selectTheme(value, () => setNotice(t('화면 모드를 저장하지 못했어요.')))}
      languagePreference={languagePreference} onLanguage={selectLanguage}
      permission={permission} onPermission={() => refreshPermission(permission !== 'error')}
      onPreview={() => push({ type: 'preview' })} onSeed={SHOW_DEMO ? async () => { await seedDemoData(localDateKey()); await load(); } : undefined}
      onAdPrivacy={ads.openPrivacyOptions} onAdRetry={ads.retryInitialization} reminderSyncFailed={reminderSyncFailed}
      reminderFailureCount={reminderScheduleFailures.length} onReminderSync={syncReminders}
      challenges={habits} onImported={async () => { try { await load(); } finally { void syncReminders(); } }} />
    : screen.type === 'calendar' && selected ? width > 0 && <HabitPager key={calendarHabits.map(item => item.id).join(',')}
      width={width} initialIndex={calendarHabits.findIndex(item => item.id === selected.id)} onPage={index => {
        const id = calendarHabits[index]?.id;
        if (id === undefined) return;
        setFeedback(undefined);
        setRoutes(current => {
          const previous = current.at(-1);
          return previous?.type === 'calendar' && previous.id !== id
            ? [...current.slice(0, -1), { type: 'calendar', id, swipeIds: previous.swipeIds }] : current;
        });
      }}>
      {calendarHabits.map(habit => <HabitCalendar key={habit.id} c={c} isDark={isDark} habit={habit} records={records[habit.id] ?? EMPTY_RECORDS}
        today={today} initialDate={habit.id === selected.id ? screen.initialDate : undefined}
        firstPracticeHint={habit.id === selected.id && screen.firstPracticeHint}
        entries={entriesByHabit.get(habit.id) ?? EMPTY_ENTRIES} exits={practiceExits.filter(item => item.entry.habitId === habit.id)} entryOrdinals={entryOrdinals}
        newEntryId={practiceEntrance?.calendar && habit.id === selected.id && habit.id === practiceEntrance.habitId ? practiceEntrance.id : undefined}
        scrollExitId={habit.id === selected.id
          ? practiceExits.findLast(item => item.scrollBeforeExit && item.entry.habitId === habit.id)?.entry.id : undefined}
        reduceMotion={reduceMotion} onEntered={finishCalendarEntrance} onExited={finishPracticeExit} onEdit={setEditEntryId}
        onRecord={() => void record(habit.id, today, 1)} onCancelRecord={() => setCancelPractice({ id: habit.id, date: today })}
        primary={habit.id === primaryId} onPrimary={() => void choosePrimary(habit.id)}
        onDetails={() => push({ type: 'detail', id: habit.id })} />)}
    </HabitPager>
    : screen.type === 'detail' && selected ? <HabitDetails key={selected.id} c={c} isDark={isDark} habit={selected} records={selectedRecords} today={today}
      permission={permission} onPermission={() => refreshPermission(true)} failures={reminderScheduleFailures} onReminderSync={syncReminders}
      onColor={async color => { await setHabitColor(selected.id, color); updateHabit(selected.id, { color }); }}
      onArchive={value => archiveHabit(selected.id, value)} onDelete={() => remove(selected.id, isArchived(selected))} />
    : <View style={s.center}><Button c={c} label={t('홈으로')} onPress={goHome} /></View>;

  return <View style={s.fill}>
    <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
    <BlurTargetView ref={launchTarget} style={s.fill}>
      <SafeAreaView ref={launchInert} style={[s.fill, { backgroundColor: c.bg }]} aria-hidden={launchVisible}
        accessibilityElementsHidden={launchVisible} importantForAccessibility={launchVisible ? 'no-hide-descendants' : 'auto'}>
        <View style={styles.frame} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
          {onboarded === true && !preview && <View style={styles.toolbar}>
            {screen.type === 'home' ? <Button c={c} label="" icon="menu" accessibilityLabel={t('메뉴 열기')} onPress={() => setMenuOpen(true)} />
              : <Button c={c} label="" icon="chevron-left" accessibilityLabel={t('뒤로')} onPress={back} />}
            <ActionPressable accessibilityRole="button" accessibilityLabel={t('ONE DAY ONE 홈')} onPress={goHome} style={s.brandAction}>
              <Text style={[s.brand, { color: c.ink }]}>ONE DAY ONE</Text>
            </ActionPressable>
            <ThemeToggle c={c} isDark={isDark} reduceMotion={reduceMotion} onPress={() => toggleTheme(() => setNotice(t('화면 모드를 저장하지 못했어요.')))} />
          </View>}
          <View style={s.body}>
            {template}
            {showRecordFeedback && screen.type === 'calendar' && feedback?.habitId === selected?.id && feedback?.date === today && <RecordFeedback key={feedback.key}
              c={c} feedback={feedback} reduceMotion={reduceMotion} onFinish={clearFeedback} />}
          </View>
          {!!notice && onboarded !== null && <View style={s.notice}>
            <Text accessibilityLiveRegion="polite" style={[styles.bodyText, { color: c.ink, flex: 1 }]}>{notice}</Text>
            <Button c={c} label="" icon="close" accessibilityLabel={t('안내 닫기')} onPress={() => setNotice('')} />
          </View>}
          <AdSpace banner={ads.banner} width={width} screen={screen.type} covered={launchVisible || menuOpen || Boolean(editingEntry || cancelPractice || badgeAward) || preview || onboarded !== true} />
        </View>
      </SafeAreaView>
    </BlurTargetView>
    {launchVisible && themeReady && <SplashOverlay ready={initialLoadFinished && width > 0} reduceMotion={reduceMotion}
      blurTarget={launchTarget} dark={isDark} onFinish={finishLaunch} />}
    {badgeAward && <HabitBadgeAwardDialog key={badgeAward.habit.id} c={c}
      title={badgeAward.habit.title} badges={badgeAward.badges} reduceMotion={reduceMotion} onClose={() => acknowledgeAward(badgeAward)} />}
    {cancelPractice && <HabitPracticeCancelDialog c={c} onClose={() => setCancelPractice(undefined)} onConfirm={async () => {
      await record(cancelPractice.id, cancelPractice.date, -1);
      setCancelPractice(undefined);
    }} />}
    {editingEntry && editingHabit && <HabitPracticeEditor key={editingEntry.id} c={c} isDark={isDark} entry={editingEntry}
      habitStart={editingHabit.startDate} today={today} dateChangesUsed={dateChangesUsed}
      onClose={() => setEditEntryId(undefined)} onSave={async fields => {
        updatePractice(await editHabitPractice(editingEntry.id, fields));
        setEditEntryId(undefined);
      }} onDelete={async () => {
        applyPracticeChange(await deleteHabitPractice(editingEntry.id));
        setEditEntryId(undefined);
      }} />}
    {menuOpen && <Modal transparent animationType="fade" visible onRequestClose={() => setMenuOpen(false)}>
      <SafeAreaView style={[s.fill, { backgroundColor: c.overlay }]}>
        <ScrollView contentContainerStyle={s.menuBackdrop}>
          <ActionPressable accessibilityRole="button" accessibilityLabel={t('메뉴 닫기')} onPress={() => setMenuOpen(false)} style={StyleSheet.absoluteFill} />
          <Panel c={c} style={s.menu}>
            <Button c={c} label={t('새 습관 만들기')} icon="plus" onPress={() => push({ type: 'create' })} />
            <Button c={c} label={t('전체 기록')} icon="chart" onPress={() => push({ type: 'stats' })} />
            <Button c={c} label={t('실천 타임라인')} icon="clock" onPress={() => push({ type: 'practice' })} />
            <Button c={c} label={t('보관함')} icon="archive" onPress={() => push({ type: 'archive' })} />
            <Button c={c} label={t('설정')} icon="settings" onPress={() => push({ type: 'settings' })} />
          </Panel>
        </ScrollView>
      </SafeAreaView>
    </Modal>}
  </View>;
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  body: { flex: 1, minHeight: 0 },
  brand: { fontSize: 14, fontWeight: '800', letterSpacing: 1.7 },
  brandAction: { flex: 1, minHeight: CONTROL_HEIGHT.action, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, justifyContent: 'center', padding: 18, gap: 14 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  menuBackdrop: { flexGrow: 1, padding: 16, alignItems: 'center', justifyContent: 'center' },
  menu: { width: '100%', maxWidth: 320 },
});
