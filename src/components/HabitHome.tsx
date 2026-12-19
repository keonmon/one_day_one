import { t, formatDate } from '../i18n';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, FlatList, StyleSheet, Text, View } from 'react-native';
import { habitStats, type DayRecord, type Habit } from '../domain/challenge';
import { habitSortDetail, sortHabitRows, type HabitSort } from '../domain/habitSort';
import { graphZeroDayColor, habitAccent, HabitArchiveBadge, HabitHistoryGraph, practiceShade } from './HabitVisuals';
import { Icon } from './Icon';
import { HabitStreaks } from './HabitMilestones';
import { HabitOrderEditor } from './HabitOrderEditor';
import { HabitSortControl } from './HabitSortControl';
import { ActionPressable, Button, CONTROL_HEIGHT, Panel, styles, type Palette } from './ui';

const EMPTY_RECORDS: DayRecord[] = [];

export function HabitHome({ c, isDark, habits, records, today, remainingIds, remainingOnly, onToggleRemaining, archived, primaryId, sort, onSort, onOpen, onCreate, onOpenArchive, onMove }: {
  c: Palette; isDark: boolean; habits: Habit[]; records: Record<number, DayRecord[]>;
  today: string; remainingIds: ReadonlySet<number>; remainingOnly: boolean; onToggleRemaining: () => void; archived: boolean; primaryId: number | null;
  sort: HabitSort; onSort: (sort: HabitSort) => Promise<void>;
  onOpen: (id: number, initialDate?: string, swipeIds?: readonly number[]) => void;
  onCreate: () => void; onOpenArchive: () => void; onMove: (id: number, step: number) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const saving = useRef(false);
  const editOrder = !archived && habits.filter(habit => habit.id !== primaryId).length > 1
    ? () => { setError(''); setEditing(true); } : undefined;
  useEffect(() => {
    if (!editing) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!saving.current) setEditing(false);
      return true;
    });
    return () => subscription.remove();
  }, [editing]);

  async function moveHabit(id: number, step: number) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError('');
    try { await onMove(id, step); }
    catch { setError(t('순서를 저장하지 못했어요. 다시 시도해 주세요.')); }
    finally { saving.current = false; setBusy(false); }
  }

  const showingRemaining = !archived && remainingOnly;
  const rows = useMemo(() => {
    const visible = habits.flatMap(habit => {
      if (showingRemaining && !remainingIds.has(habit.id)) return [];
      const days = records[habit.id] ?? EMPTY_RECORDS;
      const count = days.find(record => record.date === today)?.count ?? 0;
      return { habit, days, count, stats: habitStats(habit, days, today) };
    });
    const sorted = sortHabitRows(visible, sort, today);
    if (archived || sort === 'manual') return sorted;
    const primary = sorted.find(row => row.habit.id === primaryId);
    return primary ? [primary, ...sorted.filter(row => row !== primary)] : sorted;
  }, [archived, habits, primaryId, records, remainingIds, showingRemaining, sort, today]);
  const swipeIds = showingRemaining || sort !== 'manual' ? rows.map(({ habit }) => habit.id) : undefined;
  if (editing) return <View style={[styles.body, s.editor]}>
    <View style={s.titleRow}>
      <Text accessibilityRole="header" style={[styles.section, { color: c.ink, flex: 1 }]}>{t('습관 순서 변경')}</Text>
      <Button c={c} label={t('완료')} tone="primary" disabled={busy} onPress={() => setEditing(false)} />
    </View>
    <Text style={[styles.caption, { color: c.muted }]}>{t('손잡이를 끌어 순서를 바꿀 수 있어요. 대표 습관은 첫 자리에 고정돼요.')}</Text>
    {!!error && <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: c.danger }]}>{error}</Text>}
    <HabitOrderEditor c={c} isDark={isDark} habits={habits} primaryId={primaryId} busy={busy} onMove={moveHabit} />
  </View>;

  return <FlatList data={rows} keyExtractor={({ habit }) => String(habit.id)} contentContainerStyle={[styles.body, s.list]}
    ListHeaderComponent={<View style={s.header}>
      <View style={s.titleRow}>
        {archived ? <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>{t('보관함')}</Text>
          : <>
            <Button c={c} label={t('새 습관 만들기')} icon="plus" tone="primary" onPress={onCreate} />
            <Button c={c} label="" icon="archive" accessibilityLabel={t('보관함 열기')} style={{ marginLeft: 'auto' }} onPress={onOpenArchive} />
          </>}
      </View>
      {archived && <Text style={[styles.bodyText, { color: c.muted }]}>{t('잠시 쉬거나 마무리한 습관을 보관하는 공간이에요. 쌓아온 기록과 배지는 남고, 보관 기간의 알림과 실천율 집계는 쉬어가요. 습관 상세에서 다시 시작할 수 있어요.')}</Text>}
      {(habits.length > 0 || !archived) && <View>
        <View style={s.controls}>
          <View testID="habit-history-legend" accessible style={s.legend}
            accessibilityLabel={t('실천 횟수 범례. 회색은 0회, 이어지는 네 칸은 1회부터 4회 이상이에요.')}>
            <View style={s.swatches} aria-hidden>
              <View style={[s.legendCell, { backgroundColor: graphZeroDayColor(isDark) }]} />
              {[1, 2, 3, 4].map(count => <View key={count} style={[s.legendCell, {
                backgroundColor: practiceShade(c.surface, c.accent, count),
              }]} />)}
            </View>
            <Text style={[s.legendLabel, { color: c.muted }]}>{t('0회 → 4회+')}</Text>
          </View>
          {!archived && <Button c={c} label={t('오늘 남은 실천 {0}개', remainingIds.size)} compact icon={remainingOnly ? 'check' : undefined}
            pressed={remainingOnly} tone="outline" onPress={onToggleRemaining} />}
        </View>
        {habits.length > 0 && <View style={s.sortActions}>
          <HabitSortControl c={c} list={archived ? 'archive' : 'home'} value={sort} onChange={onSort} />
          {!archived && sort !== 'manual' && primaryId !== null && <Text accessibilityLiveRegion="polite"
            style={[styles.caption, s.primaryNote, { color: c.muted }]}>{t('대표 습관은 상단에 고정돼요')}</Text>}
          {sort === 'manual' && editOrder && <ActionPressable accessibilityRole="button" onPress={editOrder} style={s.editOrder}>
            <Text style={[styles.caption, { color: c.accent }]}>{t('순서 편집')}</Text>
          </ActionPressable>}
        </View>}
      </View>}
    </View>}
    ListEmptyComponent={<Panel c={c}>
      <Text style={[styles.section, { color: c.ink }]}>{archived ? t('보관한 습관이 없어요')
        : remainingOnly && habits.length > 0 ? t('오늘 남은 실천이 없어요') : t('어떤 습관부터 시작해 볼까요?')}</Text>
      {(!remainingOnly || habits.length === 0 || archived) && <Text style={[styles.bodyText, { color: c.muted }]}>
        {archived ? t('습관을 보관하면 이곳에서 기록을 볼 수 있어요.') : t('습관을 만들고 해냈어요를 누르면 첫 칸이 채워져요.')}
      </Text>}
    </Panel>}
    renderItem={({ item, index }) => {
      const { habit, days, count, stats } = item;
      const accent = habitAccent(isDark, habit.color);
      const primary = !archived && primaryId === habit.id;
      const showsSortDetail = archived || !['started', 'started-asc', 'rate', 'rate-asc'].includes(sort);
      return <Panel c={c} style={[s.card, index > 0 && s.cardSpacing]}>
        <ActionPressable accessibilityRole="button" accessibilityLabel={t('{0} 캘린더 열기', habit.title)} accessibilityHint={archived ? t('보관 중인 습관') : primary ? t('대표 습관') : undefined}
          onPress={() => onOpen(habit.id, undefined, swipeIds)} onLongPress={sort === 'manual' ? editOrder : undefined} style={s.cardHeading}>
          <View aria-hidden style={[s.colorMark, { backgroundColor: accent }]} />
          {archived && <HabitArchiveBadge c={c} iconOnly />}
          <Text numberOfLines={2} style={[styles.section, s.cardTitle, { color: c.ink }]}>{habit.title}</Text>
          {primary && <Icon name="star-filled" color={c.primaryStar} size={15} />}
          {!archived && <Text style={[styles.caption, { color: c.muted }]}>{t('오늘 {0}회', count)}</Text>}
          <Icon name="chevron-right" color={c.muted} size={17} />
        </ActionPressable>
        {showsSortDetail && <Text style={[styles.caption, { color: c.muted }]}>{habitSortDetail(item, sort, index + 1, today)}</Text>}
        <HabitHistoryGraph c={c} isDark={isDark} habit={habit} records={days} today={today}
          onOpen={date => onOpen(habit.id, date, swipeIds)} onLongPress={sort === 'manual' ? editOrder : undefined} />
        {!archived && <View style={s.cardFacts}>
          <Text style={[styles.caption, { color: c.muted }]}>{t('실천율 · {0}', stats.rate === null ? t('집계 전') : `${stats.rate}%`)}</Text>
          <Text style={[styles.caption, { color: c.muted }]}>{t('시작일 · {0}', formatDate(habit.startDate))}</Text>
        </View>}
        <HabitStreaks c={c} currentStreak={stats.currentStreak} bestStreak={stats.bestStreak} />
      </Panel>;
    }} />;
}

const s = StyleSheet.create({
  list: { gap: 0 },
  editor: { flex: 1, minHeight: 0 },
  header: { gap: 13, marginBottom: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  controls: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sortActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', columnGap: 8 },
  primaryNote: { alignSelf: 'center', flexShrink: 1 },
  editOrder: { minHeight: CONTROL_HEIGHT.auxiliary, justifyContent: 'center' },
  legend: { alignItems: 'stretch', gap: 3 },
  legendLabel: { fontSize: 12, lineHeight: 17, textAlign: 'center' },
  swatches: { flexDirection: 'row', gap: 3 },
  legendCell: { flex: 1, height: 11, borderRadius: 3 },
  card: { paddingTop: 10, paddingBottom: 10, gap: 8 },
  cardSpacing: { marginTop: 14 },
  cardFacts: { ...styles.wrap, columnGap: 14, rowGap: 2 },
  cardHeading: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: CONTROL_HEIGHT.auxiliary, paddingHorizontal: 2 },
  cardTitle: { flex: 1, minWidth: 0 },
  colorMark: { width: 5, height: 23, borderRadius: 3, flexShrink: 0 },
});
