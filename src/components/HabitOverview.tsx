import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { addDays, dayNumber, habitRateHistory, habitStats, isArchived, type DayRecord, type Habit } from '../domain/challenge';
import { HabitRateChart } from './HabitRateChart';
import { HabitMilestones, HabitStreaks } from './HabitMilestones';
import { habitPalette } from './HabitVisuals';
import { Button, Panel, styles, type Palette } from './ui';

export type OverviewPeriod = 7 | 30 | 'all';

export function HabitOverview({ c, isDark, habits, records, today, period, onPeriod, onOpen }: {
  c: Palette; isDark: boolean; habits: Habit[]; records: Record<number, DayRecord[]>; today: string; onOpen: (id: number) => void;
  period: OverviewPeriod; onPeriod: (period: OverviewPeriod) => void;
}) {
  const start = period === 'all' ? undefined : addDays(today, 1 - period);
  const dates = useMemo(() => {
    if (!habits.length) return [];
    const first = start ?? habits.reduce((earliest, habit) => habit.startDate < earliest ? habit.startDate : earliest, today);
    const span = Math.max(0, dayNumber(first, today) - 1);
    const segments = Math.min(span, 44);
    return segments ? Array.from({ length: segments + 1 }, (_, index) => addDays(first, Math.round(index * span / segments))) : [today];
  }, [habits, start, today]);
  const rows = useMemo(() => habits.map(habit => {
    const days = records[habit.id] ?? [];
    const lifetime = habitStats(habit, days, today);
    return { habit, lifetime, stats: start ? habitStats(habit, days, today, start) : lifetime,
      history: habitRateHistory(habit, days, dates, today, start) };
  }), [dates, habits, records, start, today]);
  const totalHistory = dates.map((date, index) => {
    const { days, practiced } = rows.reduce((sum, { history }) => ({
      days: sum.days + history[index].days, practiced: sum.practiced + history[index].practiced,
    }), { days: 0, practiced: 0 });
    return { date, rate: days ? Math.round(practiced / days * 100) : null };
  });
  const total = rows.reduce((sum, { stats }) => ({
    days: sum.days + stats.days, practiced: sum.practiced + stats.practiced, times: sum.times + stats.times,
  }), { days: 0, practiced: 0, times: 0 });
  return <ScrollView contentContainerStyle={styles.body}>
    <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>전체 기록</Text>
    <View style={styles.wrap}>
      {([7, 30, 'all'] as const).map(option => <Button key={option} c={c} label={option === 'all' ? '전체 기간' : `최근 ${option}일`}
        pressed={period === option} tone={period === option ? 'primary' : 'outline'} onPress={() => onPeriod(option)} />)}
    </View>
    <Panel c={c}>
      <RateBar c={c} label="전체 실천율" rate={total.days ? Math.round(total.practiced / total.days * 100) : null} />
      <Text style={[styles.caption, { color: c.muted }]}>실천 {total.practiced}일 / 진행 {total.days}일 · 총 {total.times}회</Text>
      <HabitRateChart c={c} label="전체 실천율 추이" points={totalHistory} />
      <Text style={[styles.caption, { color: c.muted }]}>날짜별 실천율은 선택한 기간의 시작일부터 그날까지 누적해요. 보관 기간은 집계에서 제외해요.</Text>
    </Panel>
    {rows.map(({ habit, stats, lifetime, history }) => {
      const theme = habitPalette(c, isDark, habit.color);
      return <Panel c={theme} key={habit.id}>
        <Button c={theme} label={habit.title} icon="chevron-right" accessibilityLabel={`${habit.title} 캘린더 열기`} onPress={() => onOpen(habit.id)} />
        <RateBar c={theme} label={isArchived(habit) ? '실천율 · 보관 중' : '실천율'} rate={stats.rate} />
        <Text style={[styles.caption, { color: c.muted }]}>실천 {stats.practiced}일 / 진행 {stats.days}일 · 총 {stats.times}회</Text>
        <HabitRateChart c={theme} label={habit.title + ' 실천율 추이'} points={history} />
        <HabitStreaks c={theme} currentStreak={lifetime.currentStreak} bestStreak={lifetime.bestStreak} />
        <HabitMilestones c={theme} activeDays={lifetime.activeDays} title={habit.title} />
      </Panel>;
    })}
  </ScrollView>;
}

function RateBar({ c, label, rate }: { c: Palette; label: string; rate: number | null }) {
  const value = rate === null ? '집계 전' : `${rate}%`;
  return <View accessible accessibilityLabel={`${label} ${value}`} style={s.rate}>
    <View style={styles.row}>
      <Text style={[styles.bodyText, { color: c.ink, flex: 1 }]}>{label}</Text>
      <Text style={[styles.section, { color: c.ink }]}>{value}</Text>
    </View>
    <View aria-hidden style={[s.track, { backgroundColor: c.line }]}>
      {rate !== null && <View style={[s.fill, { backgroundColor: c.accent, width: `${rate}%` }]} />}
    </View>
  </View>;
}

const s = StyleSheet.create({
  rate: { gap: 5 },
  track: { height: 9, borderRadius: 5, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 5 },
});
