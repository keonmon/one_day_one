import { t, formatDate, formatMonth, formatWeekday, getLanguage } from '../i18n';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { FIRST_PRACTICE_HINT } from '../content/onboarding';
import { addDays, canRecordToday, habitStats, isArchived, isPausedOn, mondayIndex, type DayRecord, type Habit } from '../domain/challenge';
import { earnedHabitBadges } from '../domain/habitBadges';
import type { HabitPractice } from '../domain/habitPractice';
import { HabitPracticeRow, PRACTICE_ROW_GAP, PRACTICE_ROW_MIN_HEIGHT, practiceRowsWithExits, type ExitingPractice } from './HabitPracticeLog';
import { dayTextColor, emptyDayColor, habitAccent, HabitArchiveBadge, practiceShade, WEEKDAYS } from './HabitVisuals';
import { HabitBadgeCollection, HabitStreaks } from './HabitMilestones';
import { Icon } from './Icon';
import { ActionPressable, Button, CONTROL_HEIGHT, Panel, styles, type Palette } from './ui';

function shiftMonth(month: string, offset: number) {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 1 + offset, 1)).toISOString().slice(0, 7);
}

const LIST_TOP_PADDING = StyleSheet.flatten(styles.body)?.paddingTop ?? 0;
const REVEAL_PAUSE_MS = 65;
export const PRACTICE_SCROLL_TIMEOUT_MS = 650;
const SCROLL_TOLERANCE = 4;

export function HabitCalendar({ c, isDark, habit, records, today, initialDate = today, entries, exits, entryOrdinals, newEntryId, scrollExitId, reduceMotion, firstPracticeHint,
  onEntered, onExited, onEdit, onRecord, onCancelRecord, onDetails, primary, onPrimary }: {
  c: Palette; isDark: boolean; habit: Habit; records: DayRecord[]; today: string; initialDate?: string; firstPracticeHint?: boolean;
  entries: HabitPractice[]; exits: readonly ExitingPractice[]; entryOrdinals: ReadonlyMap<number, number>; newEntryId?: number; reduceMotion: boolean;
  scrollExitId?: number;
  onEntered: (id: number) => void; onExited: (id: number) => void; onEdit: (id: number) => void;
  onRecord: () => void; onCancelRecord: () => void; onDetails: () => void; primary: boolean; onPrimary: () => void;
}) {
  const [selected, setSelected] = useState(initialDate);
  const [month, setMonth] = useState(initialDate.slice(0, 7));
  const [finishedScroll, setFinishedScroll] = useState<string>();
  const [minimumContentHeight, setMinimumContentHeight] = useState(0);
  const [showBadges, setShowBadges] = useState(false);
  const list = useRef<FlatList<HabitPractice>>(null);
  const memoOffset = useRef(0);
  const viewport = useRef({ height: 0, offset: 0, contentHeight: 0 });
  const revealScroll = useRef<{ start: () => void; checkArrival: (offset: number) => void } | undefined>(undefined);
  const rows = useMemo(() => practiceRowsWithExits(entries, exits), [entries, exits]);
  const scrollEntryId = scrollExitId ?? newEntryId;
  const scrollKey = scrollExitId !== undefined ? `exit:${scrollExitId}` : `enter:${newEntryId}`;
  const scrollIndex = scrollEntryId === undefined ? -1 : rows.findIndex(entry => entry.id === scrollEntryId);
  const accent = habitAccent(isDark, habit.color);
  const archived = isArchived(habit);
  const counts = useMemo(() => new Map(records.map(record => [record.date, record.count])), [records]);
  const stats = useMemo(() => habitStats(habit, records, today), [habit, records, today]);
  const monthFirst = `${month}-01`;
  const first = addDays(monthFirst, -mondayIndex(monthFirst));
  const canWrite = selected === today && canRecordToday(habit, today);
  const selectedCount = counts.get(selected) ?? 0;
  const statusText = selected > today ? t('다가오는 날짜') : selected < habit.startDate ? t('습관 시작 전')
    : selectedCount ? t('{0}회 실천', selectedCount) : isPausedOn(habit, selected) ? t('보관 기간') : t('미기록');
  const earliestMonth = habit.startDate < today ? habit.startDate.slice(0, 7) : today.slice(0, 7);
  const [year, number] = month.split('-').map(Number);

  useEffect(() => {
    if (scrollIndex < 0 || finishedScroll === scrollKey) return;
    let pause: ReturnType<typeof setTimeout> | undefined;
    let fallback: ReturnType<typeof setTimeout> | undefined;
    const frame = requestAnimationFrame(() => {
      const { height, offset } = viewport.current;
      if (!height || !memoOffset.current) { setFinishedScroll(scrollKey); return; }
      const rowOffset = memoOffset.current + LIST_TOP_PADDING + scrollIndex * (PRACTICE_ROW_MIN_HEIGHT + PRACTICE_ROW_GAP);
      const target = Math.max(offset, Math.round(rowOffset - height * 0.65));
      if (target - offset <= SCROLL_TOLERANCE) { setFinishedScroll(scrollKey); return; }

      const contentNeeded = Math.ceil(target + height);
      let started = false;
      const show = () => {
        clearTimeout(fallback);
        setFinishedScroll(scrollKey);
      };
      const start = () => {
        if (started || viewport.current.contentHeight < contentNeeded - 1) return;
        started = true;
        list.current?.scrollToOffset({ offset: target, animated: !reduceMotion });
        if (reduceMotion) show();
      };
      revealScroll.current = {
        start,
        checkArrival: current => {
          if (started && pause === undefined && Math.abs(current - target) <= SCROLL_TOLERANCE) {
            pause = setTimeout(show, REVEAL_PAUSE_MS);
          }
        },
      };
      // Keep the target in view as a row grows or collapses, including when it is the only row.
      setMinimumContentHeight(current => Math.max(current, contentNeeded));
      fallback = setTimeout(() => {
        if (!started) {
          const available = Math.max(0, viewport.current.contentHeight - height);
          list.current?.scrollToOffset({ offset: Math.min(target, available), animated: false });
        }
        show();
      }, PRACTICE_SCROLL_TIMEOUT_MS);
      start();
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(pause);
      clearTimeout(fallback);
      revealScroll.current = undefined;
    };
  }, [finishedScroll, reduceMotion, scrollIndex, scrollKey]);

  function moveMonth(offset: number) {
    const next = shiftMonth(month, offset);
    if (next < earliestMonth || next > today.slice(0, 7)) return;
    setMonth(next);
    setSelected(next === today.slice(0, 7) ? today : next === earliestMonth ? habit.startDate : `${next}-01`);
  }

  const header = <View style={s.header}>
    <Panel c={c}>
      <View style={[styles.wrap, s.titleGroup]}>
        {archived && <HabitArchiveBadge c={c} />}
        <Text accessibilityRole="header" style={[styles.title, { color: c.ink, flexShrink: 1 }]}>{habit.title}</Text>
      </View>
      <View style={[styles.wrap, s.dateGroup]}>
        <Text style={[styles.caption, { color: c.muted }]}>{t('{0} 시작', formatDate(habit.startDate))}</Text>
        {archived && <Text style={[styles.caption, { color: c.muted }]}>{t('{0}부터 보관', formatDate(habit.archivePeriods.at(-1)?.startDate))}</Text>}
      </View>
      {archived && <Text style={[styles.caption, { color: c.muted }]}>{t('새 실천 기록과 알림을 쉬고 있어요. 상세에서 다시 시작할 수 있어요.')}</Text>}
      <Text style={[styles.bodyText, { color: c.ink }]}>{t('진행 {0}일 · 실천 {1}일 · 총 {2}회', stats.activeDays, stats.practiced, stats.times)}</Text>
      <HabitStreaks c={c} currentStreak={stats.currentStreak} bestStreak={stats.bestStreak} />
      <View style={styles.wrap}>
        <Button c={c} label={t('배지: {0}개', earnedHabitBadges(stats).length)} icon="chevron-right" tone="outline"
          style={s.badgeButton} onPress={() => setShowBadges(true)} />
        {!archived && <ActionPressable accessibilityRole="button" accessibilityLabel={primary ? t('대표 습관') : t('대표로 설정')}
          accessibilityState={{ selected: primary }} onPress={primary ? undefined : onPrimary}
          style={[styles.button, styles.iconButton, { backgroundColor: c.soft }]}>
          <Icon name={primary ? 'star-filled' : 'star'} color={primary ? c.primaryStar : c.ink} size={20} />
        </ActionPressable>}
        <Button c={c} label={t('상세')} icon="settings" onPress={onDetails} />
      </View>
    </Panel>
    <Panel c={c}>
      <View style={s.titleRow}>
        <Text accessibilityLiveRegion="polite" style={[styles.section, { color: c.ink, flex: 1 }]}>{selected === today ? t('오늘') : formatDate(selected)} · {statusText}</Text>
        {selected === today && entries.length > 0 && <Button c={c} label={t('타임라인')} icon="clock"
          onPress={() => list.current?.scrollToOffset({ offset: memoOffset.current, animated: !reduceMotion })} />}
        {selected !== today && <Button c={c} label={t('오늘 보기')} onPress={() => { setMonth(today.slice(0, 7)); setSelected(today); }} />}
      </View>
      {canWrite && firstPracticeHint && <Text style={[styles.caption, { color: c.muted }]}>{t(FIRST_PRACTICE_HINT)}</Text>}
      {canWrite && <View style={styles.wrap}>
        <Button c={{ ...c, accent, onAccent: dayTextColor(accent) }} label={t('해냈어요')} icon="check" tone="primary"
          onPress={onRecord} style={{ flex: 1 }} />
        {selectedCount > 0 && <Button c={c} label={t('1회 취소')} icon="minus-circle" onPress={onCancelRecord} />}
      </View>}
    </Panel>
    <Panel c={c}>
      <View style={s.monthRow}>
        <Button c={c} label="" icon="chevron-left" accessibilityLabel={t('이전 달')} disabled={month <= earliestMonth} onPress={() => moveMonth(-1)} />
        <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[styles.section, { color: c.ink }]}>{formatMonth(year, number)}</Text>
        <Button c={c} label="" icon="chevron-right" accessibilityLabel={t('다음 달')} disabled={month >= today.slice(0, 7)} onPress={() => moveMonth(1)} />
      </View>
      <View style={s.week}>{WEEKDAYS.map((day, index) => <Text key={day} style={[styles.caption, s.dayName, { color: c.muted }]}>{formatWeekday(index)}</Text>)}</View>
      {Array.from({ length: 6 }, (_, week) => (
        <View key={week} style={s.week}>
          {WEEKDAYS.map((_, index) => {
            const date = addDays(first, week * 7 + index);
            if (!date.startsWith(month)) return <View key={date} style={s.day} />;
            const count = counts.get(date) ?? 0;
            const future = date > today;
            const beforeStart = date < habit.startDate;
            const paused = !count && isPausedOn(habit, date);
            const unavailable = future || beforeStart || paused;
            const backgroundColor = unavailable ? 'transparent' : count ? practiceShade(c.surface, accent, count) : emptyDayColor(isDark);
            const color = unavailable ? c.muted : dayTextColor(backgroundColor);
            const state = future ? t('다가오는 날짜') : beforeStart ? t('습관 시작 전') : paused ? t('보관 기간') : count ? t('{0}회 실천', count) : t('미기록');
            return <ActionPressable key={date} accessibilityRole="button" accessibilityLabel={`${formatDate(date)}, ${state}`}
              accessibilityState={{ selected: date === selected }} onPress={() => setSelected(date)}
              style={[s.day, { backgroundColor, borderColor: date === selected || date === today ? c.ink : 'transparent',
                borderWidth: date === selected ? 2 : 1 }]}>
              <Text style={[s.dayNumber, { color }]}>{Number(date.slice(-2))}</Text>
              {count > 0 && !unavailable && <Text style={[s.count, { color }]}>{['ko', 'ja'].includes(getLanguage()) ? t('{0}회', count) : `×${count}`}</Text>}
            </ActionPressable>;
          })}
        </View>
      ))}
    </Panel>
    <Text accessibilityRole="header" onLayout={event => { memoOffset.current = event.nativeEvent.layout.y; }}
      style={[styles.section, { color: c.ink }]}>{t('타임라인')}</Text>
  </View>;

  const calendar = <FlatList ref={list} testID="habit-calendar-list" style={s.list} data={rows} keyExtractor={entry => String(entry.id)}
    onLayout={event => { viewport.current.height = event.nativeEvent.layout.height; }}
    onContentSizeChange={(_, height) => { viewport.current.contentHeight = height; revealScroll.current?.start(); }}
    onScroll={event => {
      const { y } = event.nativeEvent.contentOffset;
      viewport.current.offset = y;
      revealScroll.current?.checkArrival(y);
    }} scrollEventThrottle={16}
    contentContainerStyle={[styles.body, { gap: 0, minHeight: minimumContentHeight }]} ListHeaderComponent={header}
    ListEmptyComponent={<Text style={[styles.caption, { color: c.muted }]}>{t('해냈어요를 누르면 시간과 함께 한 줄 메모를 남길 수 있어요.')}</Text>}
    renderItem={({ item }) => {
      const exit = exits.find(value => value.entry.id === item.id);
      const ready = item.id === scrollExitId ? finishedScroll === `exit:${item.id}`
        : item.id !== newEntryId || finishedScroll === `enter:${item.id}`;
      return <HabitPracticeRow c={c} accent={accent} entry={item} ordinal={exit?.ordinal ?? entryOrdinals.get(item.id) ?? 1} today={today}
        animate={item.id === newEntryId} ready={ready} exiting={!!exit} reduceMotion={reduceMotion}
        onEntered={onEntered} onExited={onExited} onEdit={onEdit} />;
    }} />;

  return <>
    {calendar}
    {showBadges && <HabitBadgeCollection c={c} sources={[{ title: habit.title, stats }]}
      title={habit.title} onClose={() => setShowBadges(false)} />}
  </>;
}

const s = StyleSheet.create({
  list: { flex: 1, minHeight: 0 },
  header: { gap: 16, paddingBottom: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  titleGroup: { columnGap: 6, rowGap: 4 },
  dateGroup: { columnGap: 12, rowGap: 2 },
  badgeButton: { marginRight: 'auto' },
  monthRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  week: { flexDirection: 'row', gap: 3 },
  dayName: { flex: 1, textAlign: 'center' },
  day: { flex: 1, minWidth: 0, minHeight: CONTROL_HEIGHT.auxiliary, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  dayNumber: { fontSize: 15, lineHeight: 20, fontWeight: '600', fontVariant: ['tabular-nums'] },
  count: { fontSize: 10, lineHeight: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
