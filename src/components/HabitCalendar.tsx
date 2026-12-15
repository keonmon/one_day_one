import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { addDays, canRecordToday, habitStats, isArchived, isPausedOn, mondayIndex, type DayRecord, type Habit } from '../domain/challenge';
import { earnedHabitBadges } from '../domain/habitBadges';
import type { HabitPractice } from '../domain/habitPractice';
import { HabitPracticeRow, PRACTICE_ROW_GAP, PRACTICE_ROW_MIN_HEIGHT, practiceRowsWithExits, type ExitingPractice } from './HabitPracticeLog';
import { dayTextColor, emptyDayColor, habitPalette, practiceShade, WEEKDAYS } from './HabitVisuals';
import { HabitBadgeCollection, HabitStreaks } from './HabitMilestones';
import { ActionPressable, Button, Panel, styles, type Palette } from './ui';

function shiftMonth(month: string, offset: number) {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 1 + offset, 1)).toISOString().slice(0, 7);
}

const LIST_TOP_PADDING = StyleSheet.flatten(styles.body)?.paddingTop ?? 0;
const REVEAL_PAUSE_MS = 65;
export const PRACTICE_SCROLL_TIMEOUT_MS = 650;
const SCROLL_TOLERANCE = 4;

export function HabitCalendar({ c, isDark, habit, records, today, initialDate = today, entries, exits, entryOrdinals, newEntryId, scrollExitId, reduceMotion,
  onEntered, onExited, onEdit, onRecord, onCancelRecord, onDetails }: {
  c: Palette; isDark: boolean; habit: Habit; records: DayRecord[]; today: string; initialDate?: string;
  entries: HabitPractice[]; exits: readonly ExitingPractice[]; entryOrdinals: ReadonlyMap<number, number>; newEntryId?: number; reduceMotion: boolean;
  scrollExitId?: number;
  onEntered: (id: number) => void; onExited: (id: number) => void; onEdit: (id: number) => void;
  onRecord: () => void; onCancelRecord: () => void; onDetails: () => void;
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
  const theme = habitPalette(c, isDark, habit.color);
  const counts = useMemo(() => new Map(records.map(record => [record.date, record.count])), [records]);
  const stats = useMemo(() => habitStats(habit, records, today), [habit, records, today]);
  const monthFirst = `${month}-01`;
  const first = addDays(monthFirst, -mondayIndex(monthFirst));
  const canWrite = selected === today && canRecordToday(habit, today);
  const selectedCount = counts.get(selected) ?? 0;
  const statusText = selected > today ? '다가오는 날짜' : selected < habit.startDate ? '습관 시작 전'
    : selectedCount ? `${selectedCount}회 실천` : isPausedOn(habit, selected) ? '보관 기간' : '미기록';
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
    <Panel c={theme} style={{ borderColor: theme.accent }}>
      <View style={s.titleRow}>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.ink, flex: 1 }]}>{habit.title}</Text>
        <Button c={theme} label="상세" icon="settings" onPress={onDetails} />
      </View>
      <Text style={[styles.caption, { color: theme.muted }]}>{habit.startDate} 시작{isArchived(habit) ? ' · 보관 중' : ''}</Text>
      <Text style={[styles.bodyText, { color: theme.ink }]}>진행 {stats.activeDays}일 · 실천 {stats.practiced}일 · 총 {stats.times}회</Text>
      <HabitStreaks c={theme} currentStreak={stats.currentStreak} bestStreak={stats.bestStreak} />
      <ActionPressable accessibilityRole="button" onPress={() => setShowBadges(true)} style={s.badgeLink}>
        <Text style={[styles.buttonText, { color: theme.accent }]}>받은배지: {earnedHabitBadges(stats).length}개</Text>
      </ActionPressable>
    </Panel>
    <Panel c={theme}>
      <View style={s.titleRow}>
        <Text accessibilityLiveRegion="polite" style={[styles.section, { color: theme.ink, flex: 1 }]}>{selected === today ? '오늘' : selected} · {statusText}</Text>
        {selected === today && entries.length > 0 && <Button c={theme} label="메모 보기" icon="edit"
          onPress={() => list.current?.scrollToOffset({ offset: memoOffset.current, animated: !reduceMotion })} />}
        {selected !== today && <Button c={theme} label="오늘 보기" onPress={() => { setMonth(today.slice(0, 7)); setSelected(today); }} />}
      </View>
      {canWrite && <View style={styles.wrap}>
        <Button c={theme} label="해냈어요" icon="check" tone="primary" onPress={onRecord} style={{ flex: 1 }} />
        {selectedCount > 0 && <Button c={theme} label="1회 취소" icon="minus-circle" onPress={onCancelRecord} />}
      </View>}
    </Panel>
    <Panel c={theme}>
      <View style={s.monthRow}>
        <Button c={theme} label="" icon="chevron-left" accessibilityLabel="이전 달" disabled={month <= earliestMonth} onPress={() => moveMonth(-1)} />
        <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[styles.section, { color: theme.ink }]}>{year}년 {number}월</Text>
        <Button c={theme} label="" icon="chevron-right" accessibilityLabel="다음 달" disabled={month >= today.slice(0, 7)} onPress={() => moveMonth(1)} />
      </View>
      <View style={s.week}>{WEEKDAYS.map(day => <Text key={day} style={[styles.caption, s.dayName, { color: theme.muted }]}>{day}</Text>)}</View>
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
            const backgroundColor = unavailable ? 'transparent' : count ? practiceShade(theme, count) : emptyDayColor(isDark);
            const color = unavailable ? theme.muted : dayTextColor(backgroundColor);
            const state = future ? '다가오는 날짜' : beforeStart ? '습관 시작 전' : paused ? '보관 기간' : count ? `${count}회 실천` : '미기록';
            return <ActionPressable key={date} accessibilityRole="button" accessibilityLabel={`${date}, ${state}`}
              accessibilityState={{ selected: date === selected }} onPress={() => setSelected(date)}
              style={[s.day, { backgroundColor, borderColor: date === selected || date === today ? theme.accent : 'transparent',
                borderWidth: date === selected ? 2 : 1 }]}>
              <Text style={{ color }}>{Number(date.slice(-2))}</Text>
              {count > 0 && !unavailable && <Text style={[s.count, { color }]}>{count}회</Text>}
            </ActionPressable>;
          })}
        </View>
      ))}
    </Panel>
    <Text accessibilityRole="header" onLayout={event => { memoOffset.current = event.nativeEvent.layout.y; }}
      style={[styles.section, { color: theme.ink }]}>실천 메모</Text>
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
    ListEmptyComponent={<Text style={[styles.caption, { color: theme.muted }]}>해냈어요를 누르면 시간과 함께 한 줄 메모를 남길 수 있어요.</Text>}
    renderItem={({ item }) => {
      const exit = exits.find(value => value.entry.id === item.id);
      const ready = item.id === scrollExitId ? finishedScroll === `exit:${item.id}`
        : item.id !== newEntryId || finishedScroll === `enter:${item.id}`;
      return <HabitPracticeRow c={theme} entry={item} ordinal={exit?.ordinal ?? entryOrdinals.get(item.id) ?? 1} today={today}
        animate={item.id === newEntryId} ready={ready} exiting={!!exit} reduceMotion={reduceMotion}
        onEntered={onEntered} onExited={onExited} onEdit={onEdit} />;
    }} />;

  return <>
    {calendar}
    {showBadges && <HabitBadgeCollection c={theme} sources={[{ title: habit.title, stats }]}
      title={habit.title} onClose={() => setShowBadges(false)} />}
  </>;
}

const s = StyleSheet.create({
  list: { flex: 1, minHeight: 0 },
  header: { gap: 16, paddingBottom: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badgeLink: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center' },
  monthRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  week: { flexDirection: 'row', gap: 3 },
  dayName: { flex: 1, textAlign: 'center' },
  day: { flex: 1, minWidth: 0, minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  count: { fontSize: 9, fontWeight: '800' },
});
