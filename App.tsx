import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, AppState, BackHandler, Modal, PanResponder, Platform,
  Pressable, ScrollView, StatusBar, StyleSheet, Text, View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  createChallenge, deleteChallenge, getOnboardingComplete, getPrimaryChallengeId, listAllRecords,
  listChallengeReminders, listChallenges, listRecords, saveRecord, seedDemoData,
  setOnboardingComplete, setPrimaryChallengeId, setTarget,
} from './src/data/database';
import { canEditDate, localDateKey, type Challenge, type DayRecord } from './src/domain/challenge';
import { cancelChallengeReminders, scheduleDailyReminder } from './src/services/reminders';
import { ChallengeCalendar } from './src/components/ChallengeCalendar';
import { ChallengeDashboard, CreateChallenge, type ReminderDraft } from './src/components/ChallengeForms';
import { Onboarding } from './src/components/Onboarding';
import { Pager, type PagerHandle } from './src/components/Pager';
import { Button, dark, light, Panel, styles } from './src/components/ui';

type Screen = { type: 'calendar' } | { type: 'create' } | { type: 'dashboard'; id: number };
const CALENDAR: Screen = { type: 'calendar' };
const EMPTY_RECORDS: DayRecord[] = [];

export default function App() {
  return <SafeAreaProvider><AppContent /></SafeAreaProvider>;
}

function AppContent() {
  const [screen, setScreen] = useState<Screen>(CALENDAR);
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  const [items, setItems] = useState<Challenge[]>([]);
  const [records, setRecords] = useState<Record<number, DayRecord[]>>({});
  const [primaryId, setPrimaryId] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [isDark, setIsDark] = useState(false);
  const [width, setWidth] = useState(0);
  const [today, setToday] = useState(localDateKey);
  const [notice, setNotice] = useState('');
  const [record, setRecord] = useState<{ id: number; date: string } | null>(null);
  const [recordBusy, setRecordBusy] = useState(false);
  const primaryLock = useRef(false);
  const recordLock = useRef(false);
  const navigation = useRef(false);
  const pager = useRef<PagerHandle>(null);
  const translate = useRef(new Animated.Value(0)).current;
  const c = isDark ? dark : light;
  const dashboard = screen.type === 'dashboard' ? items.find(item => item.id === screen.id) : undefined;
  const selectedIndex = Math.max(0, items.findIndex(item => item.id === selectedId));

  const load = useCallback(async (preferred?: number) => {
    const [challenges, allRecords, savedPrimary] = await Promise.all([
      listChallenges(), listAllRecords(), getPrimaryChallengeId(),
    ]);
    const primary = challenges.find(item => item.id === savedPrimary)?.id ?? challenges[0]?.id ?? null;
    setItems(challenges);
    setRecords(allRecords);
    setPrimaryId(primary);
    setSelectedId(challenges.find(item => item.id === preferred)?.id ?? primary);
  }, []);

  const initialize = useCallback(() => {
    setNotice('');
    Promise.all([load(), getOnboardingComplete()])
      .then(([, completed]) => setOnboarded(completed))
      .catch(() => setNotice('저장된 데이터를 불러오지 못했어요.'));
  }, [load]);
  useEffect(initialize, [initialize]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') setToday(localDateKey());
    });
    return () => subscription.remove();
  }, []);

  const returnToCalendar = useCallback(() => {
    if (navigation.current) return;
    navigation.current = true;
    Animated.timing(translate, { toValue: width, duration: 150, useNativeDriver: Platform.OS !== 'web' })
      .start(({ finished }) => {
        navigation.current = false;
        if (finished) setScreen(CALENDAR);
      });
  }, [translate, width]);

  const closeGesture = PanResponder.create({
    onMoveShouldSetPanResponder: (_, state) =>
      !navigation.current && state.x0 < 28 && state.dx > 10 && state.dx > Math.abs(state.dy) * 1.5,
    onPanResponderMove: (_, state) => translate.setValue(Math.max(0, Math.min(width, state.dx))),
    onPanResponderRelease: (_, state) => {
      if (state.dx > width * 0.22 || state.vx > 0.55) returnToCalendar();
      else Animated.spring(translate, { toValue: 0, useNativeDriver: Platform.OS !== 'web' }).start();
    },
    onPanResponderTerminate: () => Animated.spring(translate, { toValue: 0, useNativeDriver: Platform.OS !== 'web' }).start(),
  });

  useEffect(() => {
    if (screen.type === 'calendar') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      returnToCalendar();
      return true;
    });
    return () => subscription.remove();
  }, [screen.type, returnToCalendar]);

  const openDashboard = useCallback((id: number) => {
    translate.setValue(0);
    setScreen({ type: 'dashboard', id });
  }, [translate]);
  const openCreate = () => {
    translate.setValue(0);
    setScreen({ type: 'create' });
  };
  const makePrimary = useCallback(async (id: number) => {
    if (primaryLock.current) return;
    primaryLock.current = true;
    try {
      await setPrimaryChallengeId(id);
      setPrimaryId(id);
    } catch { setNotice('대표 챌린지를 저장하지 못했어요.'); }
    finally { primaryLock.current = false; }
  }, []);
  const openRecord = useCallback((id: number, date: string) => {
    if (canEditDate(date)) setRecord({ id, date });
  }, []);

  async function storeRecord(outcome: DayRecord['outcome']) {
    if (!record || recordLock.current || !canEditDate(record.date)) return;
    recordLock.current = true;
    setRecordBusy(true);
    try {
      await saveRecord(record.id, record.date, outcome);
      const updated = await listRecords(record.id);
      setRecords(data => ({ ...data, [record.id]: updated }));
      setRecord(null);
    } catch {
      setRecord(null);
      setNotice('기록을 저장하지 못했어요.');
    } finally { recordLock.current = false; setRecordBusy(false); }
  }

  async function create(title: string, category: string, drafts: ReminderDraft[]) {
    if (items.some(item => item.title.trim().toLowerCase() === title.toLowerCase())) {
      throw new Error('이미 사용 중인 챌린지 이름이에요.');
    }
    const id = await createChallenge(title, category, localDateKey(), drafts);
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
  async function remove(challenge: Challenge) {
    await cancelChallengeReminders(challenge.id, challenge.title);
    await deleteChallenge(challenge.id);
    await load();
    setScreen(CALENDAR);
  }
  async function advance(challenge: Challenge) {
    if (challenge.targetDays === 90) return;
    const target = challenge.targetDays === 30 ? 60 : 90;
    await setTarget(challenge.id, target);
    setItems(all => all.map(item => item.id === challenge.id ? { ...item, targetDays: target, status: 'active' } : item));
  }
  async function seed() {
    await seedDemoData(today);
    await load();
    setScreen(CALENDAR);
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
        ) : !onboarded ? (
          width > 0 && <Onboarding c={c} width={width} onFinish={async () => {
            await setOnboardingComplete();
            setOnboarded(true);
          }} />
        ) : (
          <>
            <View style={s.calendarLayer} pointerEvents={screen.type === 'calendar' ? 'auto' : 'none'}
              accessibilityElementsHidden={screen.type !== 'calendar'} importantForAccessibility={screen.type === 'calendar' ? 'auto' : 'no-hide-descendants'}>
              <View style={styles.toolbar}>
                <Text style={[s.brand, { color: c.ink }]}>ONE DAY ONE</Text>
                <Button c={c} label={isDark ? '☀' : '◐'} accessibilityLabel={isDark ? '라이트 모드' : '다크 모드'}
                  onPress={() => setIsDark(value => !value)} />
              </View>
              {items.length > 0 ? (
                <>
                  <View style={s.nav}>
                    {items.length > 1 && <Button c={c} label="‹" accessibilityLabel="이전 챌린지" disabled={selectedIndex === 0} onPress={() => pager.current?.goTo(selectedIndex - 1)} />}
                    <ChallengeTabs c={c} items={items} primaryId={primaryId} selectedId={selectedId} onSelect={index => pager.current?.goTo(index)} />
                    {items.length > 1 && <Button c={c} label="›" accessibilityLabel="다음 챌린지" disabled={selectedIndex === items.length - 1} onPress={() => pager.current?.goTo(selectedIndex + 1)} />}
                  </View>
                  {width > 0 && <Pager key={items.map(item => item.id).join(',')} ref={pager} width={width} initialIndex={selectedIndex}
                    onPage={index => setSelectedId(items[index].id)}>
                    {items.map(item => (
                      <ChallengeCalendar key={item.id} c={c} challenge={item} records={records[item.id] ?? EMPTY_RECORDS}
                        today={today} primary={item.id === primaryId} onPrimary={makePrimary} onDashboard={openDashboard} onRecord={openRecord} />
                    ))}
                  </Pager>}
                </>
              ) : (
                <View style={s.center}>
                  <Panel c={c} style={[s.empty, { backgroundColor: c.soft }]}>
                    <Text style={[styles.title, { color: c.ink }]}>오늘부터, 하나씩.</Text>
                    <Text style={[styles.bodyText, { color: c.muted }]}>이어가고 싶은 작은 목표를 정하고 첫 챌린지를 시작해 보세요.</Text>
                    <Button c={c} label="＋ 첫 챌린지 만들기" tone="primary" onPress={openCreate} />
                    {__DEV__ && <Button c={c} label="테스트 데이터 추가" onPress={() => void seed().catch(() => setNotice('테스트 데이터를 추가하지 못했어요.'))} />}
                  </Panel>
                </View>
              )}
              {!!notice && (
                <View style={s.notice}>
                  <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: c.ink, flex: 1 }]}>{notice}</Text>
                  <Button c={c} label="닫기" onPress={() => setNotice('')} />
                </View>
              )}
              <View style={s.footer}>
                {items.length > 0 && <Button c={c} label="＋ 새 챌린지" tone="primary" style={{ alignSelf: 'flex-end' }} onPress={openCreate} />}
                <View accessibilityLabel="광고 영역" style={[s.ad, { borderColor: c.line, backgroundColor: c.surface }]}>
                  <Text style={[styles.caption, { color: c.muted }]}>광고 영역</Text>
                </View>
              </View>
            </View>
            {screen.type !== 'calendar' && (
              <Animated.View style={[s.detail, { backgroundColor: c.bg, transform: [{ translateX: translate }] }]} {...closeGesture.panHandlers}>
                <View style={styles.toolbar}>
                  <Button c={c} label="‹ 캘린더" onPress={returnToCalendar} />
                  <Text style={[s.brand, { color: c.muted }]}>{screen.type === 'dashboard' ? '대시보드' : '챌린지 만들기'}</Text>
                </View>
                {screen.type === 'create' && <CreateChallenge c={c} isDark={isDark} customName={`챌린지${nameNumber}`} onCreate={create} />}
                {dashboard && <ChallengeDashboard key={dashboard.id} c={c} isDark={isDark} challenge={dashboard}
                  today={today} records={records[dashboard.id] ?? EMPTY_RECORDS} primary={dashboard.id === primaryId}
                  onPrimary={() => void makePrimary(dashboard.id)} onAdvance={() => advance(dashboard)} onDelete={() => remove(dashboard)} onSeed={seed} />}
              </Animated.View>
            )}
          </>
        )}
        {record && (
          <Modal visible transparent animationType="fade" onRequestClose={() => { if (!recordBusy) setRecord(null); }}>
            <View style={s.scrim}>
              <Pressable accessibilityLabel="기록 창 닫기" onPress={() => !recordBusy && setRecord(null)} style={StyleSheet.absoluteFill} />
              <Panel c={c} style={s.record}>
                <Text style={[styles.section, { color: c.ink }]}>{record.date === today ? '오늘의 기록' : record.date}</Text>
                <Text style={[styles.caption, { color: c.muted }]}>{items.find(item => item.id === record.id)?.title}</Text>
                <View style={styles.row}>
                  <Button c={c} label="성공" tone="primary" style={{ flex: 1 }} disabled={recordBusy} onPress={() => storeRecord('success')} />
                  <Button c={c} label="실패" tone="danger" style={{ flex: 1 }} disabled={recordBusy} onPress={() => storeRecord('failure')} />
                </View>
                <Button c={c} label="취소" disabled={recordBusy} onPress={() => setRecord(null)} />
              </Panel>
            </View>
          </Modal>
        )}
      </View>
    </SafeAreaView>
  );
}

function ChallengeTabs({ c, items, primaryId, selectedId, onSelect }: {
  c: typeof light; items: Challenge[]; primaryId: number | null; selectedId: number | null; onSelect: (index: number) => void;
}) {
  const ref = useRef<React.ElementRef<typeof ScrollView>>(null);
  const layouts = useRef<Record<number, number>>({});
  useEffect(() => {
    if (selectedId !== null && layouts.current[selectedId] !== undefined) {
      ref.current?.scrollTo({ x: Math.max(0, layouts.current[selectedId] - 20), animated: true });
    }
  }, [selectedId]);
  return (
    <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1, minWidth: 0 }} contentContainerStyle={styles.row}>
      {items.map((item, index) => (
        <View key={item.id} onLayout={event => {
          layouts.current[item.id] = event.nativeEvent.layout.x;
          if (item.id === selectedId) ref.current?.scrollTo({ x: Math.max(0, layouts.current[item.id] - 20), animated: false });
        }}>
          <Button c={c} label={`${primaryId === item.id ? '★ ' : ''}${item.title.length > 16 ? `${item.title.slice(0, 16)}…` : item.title}`}
            accessibilityLabel={`${item.title}${primaryId === item.id ? ', 대표 챌린지' : ''}`}
            tone={selectedId === item.id ? 'primary' : 'quiet'} onPress={() => onSelect(index)} />
        </View>
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1 },
  calendarLayer: { flex: 1, minHeight: 0, gap: 8 },
  brand: { fontSize: 14, fontWeight: '800', letterSpacing: 1.7 },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, marginBottom: 4 },
  center: { flex: 1, justifyContent: 'center', padding: 18, gap: 14 },
  empty: { padding: 22, gap: 18 },
  footer: { paddingHorizontal: 16, paddingBottom: 8, gap: 8 },
  ad: { height: 40, borderWidth: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  detail: { ...StyleSheet.absoluteFill, zIndex: 1 },
  scrim: { flex: 1, backgroundColor: '#111b2077', justifyContent: 'center', padding: 16 },
  record: { alignSelf: 'center', width: '100%', maxWidth: 420, padding: 20 },
});
