import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { addDays, canRecordToday, habitStats, isArchived, isPausedOn, MILESTONES, mondayIndex, type DayRecord, type Habit } from '../domain/challenge';
import { dayTextColor, emptyDayColor, habitPalette, practiceShade, WEEKDAYS } from './HabitVisuals';
import { ActionPressable, Button, Panel, styles, type Palette } from './ui';

function shiftMonth(month: string, offset: number) {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 1 + offset, 1)).toISOString().slice(0, 7);
}

export function HabitCalendar({ c, isDark, habit, records, today, initialDate = today, onRecord, onDetails }: {
  c: Palette; isDark: boolean; habit: Habit; records: DayRecord[]; today: string; initialDate?: string;
  onRecord: (change: 1 | -1) => void; onDetails: () => void;
}) {
  const [selected, setSelected] = useState(initialDate);
  const [month, setMonth] = useState(initialDate.slice(0, 7));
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

  function moveMonth(offset: number) {
    const next = shiftMonth(month, offset);
    if (next < earliestMonth || next > today.slice(0, 7)) return;
    setMonth(next);
    setSelected(next === today.slice(0, 7) ? today : next === earliestMonth ? habit.startDate : `${next}-01`);
  }

  return <ScrollView contentContainerStyle={styles.body}>
    <Panel c={theme} style={{ borderColor: theme.accent }}>
      <View style={s.titleRow}>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.ink, flex: 1 }]}>{habit.title}</Text>
        <Button c={theme} label="상세" icon="settings" onPress={onDetails} />
      </View>
      <Text style={[styles.caption, { color: theme.muted }]}>{habit.startDate} 시작{isArchived(habit) ? ' · 보관 중' : ''}</Text>
      <Text style={[styles.bodyText, { color: theme.ink }]}>진행 {stats.activeDays}일 · 실천 {stats.practiced}일 · 총 {stats.times}회</Text>
      <View style={styles.wrap} accessibilityLabel="누적 진행일 달성 지점">
        {MILESTONES.map(day => <Text key={day} style={[s.milestone, { color: stats.activeDays >= day ? theme.accent : theme.muted,
          backgroundColor: stats.activeDays >= day ? theme.soft : theme.surface, borderColor: theme.line }]}>
          {day}일{stats.activeDays >= day ? ' 달성' : ''}
        </Text>)}
      </View>
    </Panel>
    <Panel c={theme}>
      <View style={s.titleRow}>
        <Text accessibilityLiveRegion="polite" style={[styles.section, { color: theme.ink, flex: 1 }]}>{selected === today ? '오늘' : selected} · {statusText}</Text>
        {selected !== today && <Button c={theme} label="오늘 보기" onPress={() => { setMonth(today.slice(0, 7)); setSelected(today); }} />}
      </View>
      {canWrite && <View style={styles.wrap}>
        <Button c={theme} label="해냈어요" icon="check" tone="primary" onPress={() => onRecord(1)} style={{ flex: 1 }} />
        {selectedCount > 0 && <Button c={theme} label="1회 취소" icon="minus-circle" onPress={() => onRecord(-1)} />}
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
  </ScrollView>;
}

const s = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  monthRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  week: { flexDirection: 'row', gap: 3 },
  dayName: { flex: 1, textAlign: 'center' },
  day: { flex: 1, minWidth: 0, minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  count: { fontSize: 9, fontWeight: '800' },
  milestone: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 11, borderWidth: 1, fontSize: 12, fontWeight: '700' },
});
