import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { addDays, habitStats, isArchived, type DayRecord, type Habit } from '../domain/challenge';
import { Button, Panel, styles, type Palette } from './ui';

export type OverviewPeriod = 7 | 30 | 'all';

export function HabitOverview({ c, habits, records, today, period, onPeriod, onOpen }: {
  c: Palette; habits: Habit[]; records: Record<number, DayRecord[]>; today: string; onOpen: (id: number) => void;
  period: OverviewPeriod; onPeriod: (period: OverviewPeriod) => void;
}) {
  const start = period === 'all' ? undefined : addDays(today, 1 - period);
  const rows = habits.map(habit => ({ habit, stats: habitStats(habit, records[habit.id] ?? [], today, start) }));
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
      <Text style={[styles.section, { color: c.ink }]}>전체 실천율 {total.days ? `${Math.round(total.practiced / total.days * 100)}%` : '집계 전'}</Text>
      <Text style={[styles.caption, { color: c.muted }]}>실천 {total.practiced}일 / 진행 {total.days}일 · 총 {total.times}회</Text>
      <Text style={[styles.caption, { color: c.muted }]}>보관 기간은 집계에서 제외해요.</Text>
    </Panel>
    {rows.map(({ habit, stats }) => <Panel c={c} key={habit.id}>
      <Button c={c} label={habit.title} icon="chevron-right" accessibilityLabel={`${habit.title} 캘린더 열기`} onPress={() => onOpen(habit.id)} />
      <Text style={[styles.bodyText, { color: c.ink }]}>{isArchived(habit) ? '보관 중 · ' : ''}실천율 {stats.rate === null ? '집계 전' : `${stats.rate}%`}</Text>
      <Text style={[styles.caption, { color: c.muted }]}>실천 {stats.practiced}일 / 진행 {stats.days}일 · 총 {stats.times}회</Text>
    </Panel>)}
  </ScrollView>;
}
