import { t, formatDate } from '../i18n';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { habitRateDates, habitRateHistory, habitStats, isArchived, practiceRate, ratePeriodStart, type DayRecord, type Habit, type RatePeriod } from '../domain/challenge';
import { habitSortDetail, sortHabitRows, type HabitSort } from '../domain/habitSort';
import { HabitRateChart, HabitRatePeriodPicker } from './HabitRateChart';
import { HabitBadgeButton, HabitBadgeCollection, HabitStreaks } from './HabitMilestones';
import { HabitSortControl } from './HabitSortControl';
import { blend, habitAccent, HabitArchiveBadge } from './HabitVisuals';
import { Icon } from './Icon';
import { Button, Panel, SelectionGroup, styles, type Palette } from './ui';

const HABIT_STATUS_OPTIONS = [
  { value: 'all', label: '전체', accessibilityLabel: '전체 습관' },
  { value: 'active', label: '진행 중', accessibilityLabel: '진행 중 습관' },
  { value: 'archived', label: '보관 중', accessibilityLabel: '보관 중 습관' },
] as const;

export type HabitStatusFilter = typeof HABIT_STATUS_OPTIONS[number]['value'];

export function HabitOverview({ c, isDark, habits, records, today, primaryId, sort, onSort, period, onPeriod, statusFilter, onStatusFilter, onOpen, remainingCount, onOpenRemaining }: {
  c: Palette; isDark: boolean; habits: Habit[]; records: Record<number, DayRecord[]>; today: string; primaryId: number | null;
  sort: HabitSort; onSort: (sort: HabitSort) => Promise<void>; onOpen: (id: number, swipeIds: readonly number[]) => void;
  period: RatePeriod; onPeriod: (period: RatePeriod) => void;
  statusFilter: HabitStatusFilter; onStatusFilter: (status: HabitStatusFilter) => void;
  remainingCount: number; onOpenRemaining: () => void;
}) {
  const [showBadges, setShowBadges] = useState(false);
  const visibleHabits = useMemo(() => habits.filter(habit =>
    statusFilter === 'all' || isArchived(habit) === (statusFilter === 'archived')), [habits, statusFilter]);
  const filterLabel = t(HABIT_STATUS_OPTIONS.find(option => option.value === statusFilter)?.accessibilityLabel ?? '전체 습관');
  const start = ratePeriodStart(period, today);
  const dates = useMemo(() => {
    if (!visibleHabits.length) return [];
    const first = start ?? visibleHabits.reduce((earliest, habit) => habit.startDate < earliest ? habit.startDate : earliest, today);
    return habitRateDates(first, today);
  }, [visibleHabits, start, today]);
  const rows = useMemo(() => visibleHabits.map(habit => {
    const days = records[habit.id] ?? [];
    const lifetime = habitStats(habit, days, today);
    return { habit, days, lifetime, stats: start ? habitStats(habit, days, today, start) : lifetime,
      history: habitRateHistory(habit, days, dates, today, start) };
  }), [dates, visibleHabits, records, start, today]);
  const sorted = useMemo(() => sortHabitRows(rows, sort, today), [rows, sort, today]);
  const swipeIds = sorted.map(({ habit }) => habit.id);
  const series = sorted.map(({ habit, history }) => ({
    id: habit.id, label: habit.title, color: habitAccent(isDark, habit.color), points: history, archived: isArchived(habit),
  }));
  const total = rows.reduce((sum, { stats }) => ({
    days: sum.days + stats.days, practiced: sum.practiced + stats.practiced, times: sum.times + stats.times,
  }), { days: 0, practiced: 0, times: 0 });
  const showsSortDetail = !['rate', 'rate-asc', 'started', 'started-asc'].includes(sort);
  return <ScrollView contentContainerStyle={styles.body} stickyHeaderIndices={[1]}>
    <View style={styles.row}>
      <Text accessibilityRole="header" style={[styles.title, { color: c.ink, flex: 1 }]}>{t('전체 기록')}</Text>
      <HabitBadgeButton c={c} allHabits onPress={() => setShowBadges(true)} />
    </View>
    <View style={[s.stickyFilters, { backgroundColor: c.bg, borderBottomColor: c.line }]}>
      <HabitRatePeriodPicker c={c} period={period} onPeriod={onPeriod} />
      <View style={s.statusFilterRow}>
        <SelectionGroup<HabitStatusFilter> c={c} accessibilityLabel={t('습관 상태')} variant="pills"
          options={HABIT_STATUS_OPTIONS.map(option => ({ ...option, label: t(option.label), accessibilityLabel: t(option.accessibilityLabel) }))}
          value={statusFilter} onChange={onStatusFilter} />
      </View>
    </View>
    <Panel c={c}>
      <RateBar c={c} label={t('실천율')} rate={practiceRate(total.practiced, total.days)} />
      <Text style={[styles.caption, { color: c.muted }]}>{t('실천 {0}일 / 진행 {1}일 · 총 {2}회', total.practiced, total.days, total.times)}</Text>
      {visibleHabits.some(isArchived) && <Text style={[styles.caption, { color: c.muted }]}>{t('보관한 습관의 이전 기록도 포함해요. 쉬는 기간은 실천율에 반영하지 않아요.')}</Text>}
      {statusFilter !== 'archived' && <Button c={c} label={t('오늘 미실천 습관 {0}개', remainingCount)} icon="chevron-right" tone="primary" onPress={onOpenRemaining} />}
    </Panel>
    {showBadges && <HabitBadgeCollection c={c} allHabits title={filterLabel} sources={rows.map(({ habit, lifetime }) => ({ title: habit.title, stats: lifetime }))}
      onClose={() => setShowBadges(false)} />}
    <Panel c={c}>
      <Text accessibilityRole="header" style={[styles.section, { color: c.ink }]}>{t('습관별 실천율 비교')}</Text>
      <HabitRateChart c={c} label={t('습관별 실천율 비교')} dates={dates} series={series} />
      <Text style={[styles.caption, { color: c.muted }]}>{t('선택한 기간의 시작일부터 날짜별로 누적해요. 보관 기간은 집계에서 제외해요.')}</Text>
    </Panel>
    {rows.length === 0 && <Panel c={c}>
      <Text style={[styles.bodyText, { color: c.muted }]}>{statusFilter === 'all' ? t('아직 등록된 습관이 없어요.')
        : statusFilter === 'archived' ? t('보관한 습관이 없어요') : t('진행 중인 습관이 없어요.')}</Text>
    </Panel>}
    {rows.length > 0 && <View style={s.sortedSection}>
      <HabitSortControl c={c} list="stats" value={sort} onChange={onSort} />
      <View style={s.cards}>
        {sorted.map((row, index) => {
          const { habit, stats, lifetime } = row;
          const color = habitAccent(isDark, habit.color);
          const buttonPalette = { ...c, ink: color, soft: blend(c.surface, color, isDark ? 0.16 : 0.1) };
          return <Panel c={c} key={habit.id}>
            <View style={styles.row}>
              {habit.id === primaryId && <View accessible accessibilityLabel={t('대표 습관')}>
                <Icon name="star-filled" color={c.primaryStar} size={16} />
              </View>}
              <Button c={buttonPalette} label={habit.title} icon="chevron-right" style={s.habitButton}
                leading={isArchived(habit) ? <HabitArchiveBadge c={c} iconOnly /> : undefined}
                accessibilityLabel={t('{0} 캘린더 열기{1}', habit.title, isArchived(habit) ? t(', 보관 중') : '')}
                onPress={() => onOpen(habit.id, swipeIds)} />
            </View>
            {isArchived(habit) && <Text style={[styles.caption, { color: c.muted }]}>{t('{0}부터 보관', formatDate(habit.archivePeriods.at(-1)?.startDate))}</Text>}
            {showsSortDetail && <Text style={[styles.caption, { color: c.muted }]}>{habitSortDetail(row, sort, index + 1, today)}</Text>}
            <RateBar c={c} color={color} label={t('실천율')} rate={stats.rate} />
            <Text style={[styles.caption, { color: c.muted }]}>{t('시작일 {0} · 실천 {1}일 / 진행 {2}일{3}', formatDate(habit.startDate), stats.practiced, stats.days, sort === 'times' ? '' : t(' · 총 {0}회', stats.times))}</Text>
            <HabitStreaks c={c} currentStreak={lifetime.currentStreak} bestStreak={lifetime.bestStreak} />
          </Panel>;
        })}
      </View>
    </View>}
  </ScrollView>;
}

function RateBar({ c, color, label, rate }: { c: Palette; color?: string; label: string; rate: number | null }) {
  const value = rate === null ? t('집계 전') : `${rate}%`;
  return <View accessible accessibilityLabel={`${label} ${value}`} style={s.rate}>
    <View style={styles.row}>
      <Text style={[styles.bodyText, { color: c.ink, flex: 1 }]}>{label}</Text>
      <Text style={[styles.section, s.rateNumber, !color && rate !== null && s.summaryNumber,
        { color: !color && rate !== null ? c.accent : c.ink }]}>{value}</Text>
    </View>
    <View aria-hidden style={[s.track, { backgroundColor: c.line }]}>
      {rate !== null && <View style={[s.fill, { backgroundColor: color ?? c.accent, width: `${rate}%` }]} />}
    </View>
  </View>;
}

const s = StyleSheet.create({
  stickyFilters: { marginHorizontal: -18, paddingHorizontal: 18, paddingVertical: 4, borderBottomWidth: 1 },
  // Native StickyHeader moves the outer View's styles to a wrapper. Keep the spacing on the inner row.
  statusFilterRow: { marginTop: 8 },
  sortedSection: { gap: 2 },
  cards: { gap: 16 },
  habitButton: { flex: 1 },
  rate: { gap: 5 },
  rateNumber: { fontVariant: ['tabular-nums'] },
  summaryNumber: { fontSize: 26, lineHeight: 34, fontWeight: '800' },
  track: { height: 9, borderRadius: 5, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 5 },
});
