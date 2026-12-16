import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { habitRateDates, habitRateHistory, habitStats, isArchived, practiceRate, ratePeriodStart, type DayRecord, type Habit, type RatePeriod } from '../domain/challenge';
import { habitSortDetail, sortHabitRows, type HabitSort } from '../domain/habitSort';
import { HabitRateChart, HabitRatePeriodPicker } from './HabitRateChart';
import { HabitBadgeButton, HabitBadgeCollection, HabitStreaks } from './HabitMilestones';
import { HabitSortControl } from './HabitSortControl';
import { blend, habitAccent } from './HabitVisuals';
import { Icon } from './Icon';
import { Button, Panel, styles, type Palette } from './ui';

export function HabitOverview({ c, isDark, habits, records, today, primaryId, sort, onSort, period, onPeriod, onOpen, remainingCount, onOpenRemaining }: {
  c: Palette; isDark: boolean; habits: Habit[]; records: Record<number, DayRecord[]>; today: string; primaryId: number | null;
  sort: HabitSort; onSort: (sort: HabitSort) => Promise<void>; onOpen: (id: number, swipeIds: readonly number[]) => void;
  period: RatePeriod; onPeriod: (period: RatePeriod) => void;
  remainingCount: number; onOpenRemaining: () => void;
}) {
  const [showBadges, setShowBadges] = useState(false);
  const start = ratePeriodStart(period, today);
  const dates = useMemo(() => {
    if (!habits.length) return [];
    const first = start ?? habits.reduce((earliest, habit) => habit.startDate < earliest ? habit.startDate : earliest, today);
    return habitRateDates(first, today);
  }, [habits, start, today]);
  const rows = useMemo(() => habits.map(habit => {
    const days = records[habit.id] ?? [];
    const lifetime = habitStats(habit, days, today);
    return { habit, days, lifetime, stats: start ? habitStats(habit, days, today, start) : lifetime,
      history: habitRateHistory(habit, days, dates, today, start) };
  }), [dates, habits, records, start, today]);
  const sorted = useMemo(() => sortHabitRows(rows, sort, today), [rows, sort, today]);
  const swipeIds = sorted.map(({ habit }) => habit.id);
  const series = sorted.map(({ habit, history }) => ({
    id: habit.id, label: habit.title, color: habitAccent(isDark, habit.color), points: history,
  }));
  const total = rows.reduce((sum, { stats }) => ({
    days: sum.days + stats.days, practiced: sum.practiced + stats.practiced, times: sum.times + stats.times,
  }), { days: 0, practiced: 0, times: 0 });
  const showsSortDetail = !['rate', 'rate-asc', 'started', 'started-asc'].includes(sort);
  return <ScrollView contentContainerStyle={styles.body} stickyHeaderIndices={[1]}>
    <View style={styles.row}>
      <Text accessibilityRole="header" style={[styles.title, { color: c.ink, flex: 1 }]}>전체 기록</Text>
      <HabitBadgeButton c={c} allHabits onPress={() => setShowBadges(true)} />
    </View>
    <View style={[s.stickyFilters, { backgroundColor: c.bg }]}>
      <HabitRatePeriodPicker c={c} period={period} onPeriod={onPeriod} />
    </View>
    <Panel c={c}>
      <RateBar c={c} label="전체 실천율" rate={practiceRate(total.practiced, total.days)} />
      <Text style={[styles.caption, { color: c.muted }]}>실천 {total.practiced}일 / 진행 {total.days}일 · 총 {total.times}회</Text>
      <Button c={c} label={`오늘 미실천 습관 ${remainingCount}개`} icon="chevron-right" tone="primary" onPress={onOpenRemaining} />
    </Panel>
    {showBadges && <HabitBadgeCollection c={c} allHabits title="전체 습관" sources={rows.map(({ habit, lifetime }) => ({ title: habit.title, stats: lifetime }))}
      onClose={() => setShowBadges(false)} />}
    <Panel c={c}>
      <Text accessibilityRole="header" style={[styles.section, { color: c.ink }]}>습관별 실천율 비교</Text>
      <HabitRateChart c={c} label="습관별 실천율 비교" dates={dates} series={series} />
      <Text style={[styles.caption, { color: c.muted }]}>선택한 기간의 시작일부터 날짜별로 누적해요. 보관 기간은 집계에서 제외해요.</Text>
    </Panel>
    {rows.length > 0 && <View style={s.sortedSection}>
      <HabitSortControl c={c} list="stats" value={sort} onChange={onSort} />
      <View style={s.cards}>
        {sorted.map((row, index) => {
          const { habit, stats, lifetime } = row;
          const color = habitAccent(isDark, habit.color);
          const buttonPalette = { ...c, ink: color, soft: blend(c.surface, color, isDark ? 0.16 : 0.1) };
          return <Panel c={c} key={habit.id}>
            <View style={styles.row}>
              {habit.id === primaryId && <View accessible accessibilityLabel="대표 습관">
                <Icon name="star-filled" color={c.primaryStar} size={16} />
              </View>}
              <Button c={buttonPalette} label={habit.title} icon="chevron-right" style={s.habitButton}
                accessibilityLabel={`${habit.title} 캘린더 열기`} onPress={() => onOpen(habit.id, swipeIds)} />
            </View>
            {showsSortDetail && <Text style={[styles.caption, { color: c.muted }]}>{habitSortDetail(row, sort, index + 1, today)}</Text>}
            <RateBar c={c} color={color} label={isArchived(habit) ? '실천율 · 보관 중' : '실천율'} rate={stats.rate} />
            <Text style={[styles.caption, { color: c.muted }]}>시작일 {habit.startDate} · 실천 {stats.practiced}일 / 진행 {stats.days}일{sort === 'times' ? '' : ` · 총 ${stats.times}회`}</Text>
            <HabitStreaks c={c} currentStreak={lifetime.currentStreak} bestStreak={lifetime.bestStreak} />
          </Panel>;
        })}
      </View>
    </View>}
  </ScrollView>;
}

function RateBar({ c, color, label, rate }: { c: Palette; color?: string; label: string; rate: number | null }) {
  const value = rate === null ? '집계 전' : `${rate}%`;
  return <View accessible accessibilityLabel={`${label} ${value}`} style={s.rate}>
    <View style={styles.row}>
      <Text style={[styles.bodyText, { color: c.ink, flex: 1 }]}>{label}</Text>
      <Text style={[styles.section, { color: !color && rate !== null ? c.accent : c.ink }]}>{value}</Text>
    </View>
    <View aria-hidden style={[s.track, { backgroundColor: c.line }]}>
      {rate !== null && <View style={[s.fill, { backgroundColor: color ?? c.accent, width: `${rate}%` }]} />}
    </View>
  </View>;
}

const s = StyleSheet.create({
  stickyFilters: { marginHorizontal: -18, paddingHorizontal: 18, paddingVertical: 4 },
  sortedSection: { gap: 2 },
  cards: { gap: 16 },
  habitButton: { flex: 1 },
  rate: { gap: 5 },
  track: { height: 9, borderRadius: 5, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 5 },
});
