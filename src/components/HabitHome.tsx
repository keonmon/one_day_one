import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, FlatList, StyleSheet, Text, View } from 'react-native';
import { canRecordToday, habitStats, type DayRecord, type Habit } from '../domain/challenge';
import { emptyDayColor, habitAccent, HabitHistoryGraph, outOfScopeDayColor, practiceShade } from './HabitVisuals';
import { Icon } from './Icon';
import { HabitStreaks } from './HabitMilestones';
import { HabitOrderEditor } from './HabitOrderEditor';
import { ActionPressable, Button, Panel, styles, type Palette } from './ui';

const EMPTY_RECORDS: DayRecord[] = [];

export function HabitHome({ c, isDark, habits, records, today, remainingOnly, onToggleRemaining, archived, primaryId, onOpen, onCreate, onMove }: {
  c: Palette; isDark: boolean; habits: Habit[]; records: Record<number, DayRecord[]>;
  today: string; remainingOnly: boolean; onToggleRemaining: () => void; archived: boolean; primaryId: number | null;
  onOpen: (id: number, initialDate?: string) => void; onCreate: () => void; onMove: (id: number, step: number) => Promise<void>;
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
    catch { setError('순서를 저장하지 못했어요. 다시 시도해 주세요.'); }
    finally { saving.current = false; setBusy(false); }
  }

  const visibleHabits = !archived && remainingOnly ? habits.filter(habit => canRecordToday(habit, today)
    && !records[habit.id]?.some(record => record.date === today && record.count > 0)) : habits;
  if (editing) return <View style={[styles.body, s.editor]}>
    <View style={s.titleRow}>
      <Text accessibilityRole="header" style={[styles.section, { color: c.ink, flex: 1 }]}>습관 순서 변경</Text>
      <Button c={c} label="완료" tone="primary" disabled={busy} onPress={() => setEditing(false)} />
    </View>
    <Text style={[styles.caption, { color: c.muted }]}>손잡이를 끌어 순서를 바꿀 수 있어요. 대표 습관은 첫 자리에 고정돼요.</Text>
    {!!error && <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: c.danger }]}>{error}</Text>}
    <HabitOrderEditor c={c} isDark={isDark} habits={habits} primaryId={primaryId} busy={busy} onMove={moveHabit} />
  </View>;

  return <FlatList data={visibleHabits} keyExtractor={habit => String(habit.id)} contentContainerStyle={[styles.body, s.list]}
    ListHeaderComponent={<View style={s.header}>
      <View style={s.titleRow}>
        {archived ? <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>보관함</Text>
          : <Button c={c} label="새 습관 만들기" icon="plus" tone="primary" onPress={onCreate} />}
      </View>
      {(habits.length > 0 || !archived) && <View style={s.controls}>
        <View testID="habit-history-legend" accessible style={s.legend}
          accessibilityLabel="가장 옅은 회색은 대상 아님, 그보다 또렷한 회색은 미실천이에요. 실천 색은 횟수에 따라 네 단계로 달라져요.">
          <View style={s.legendGroup} aria-hidden>
            <View style={[s.legendCell, { backgroundColor: outOfScopeDayColor(isDark) }]} />
            <Text style={[s.legendLabel, { color: c.muted }]}>대상 아님</Text>
          </View>
          <View style={s.legendGroup} aria-hidden>
            <View style={[s.legendCell, { backgroundColor: emptyDayColor(isDark) }]} />
            <Text style={[s.legendLabel, { color: c.muted }]}>미실천</Text>
          </View>
          <View style={s.legendGroup} aria-hidden>
            <View style={s.swatches}>
              {[1, 2, 3, 4].map(count => <View key={count} style={[s.legendCell, {
                backgroundColor: practiceShade(c.surface, c.accent, count),
              }]} />)}
            </View>
            <Text style={[s.legendLabel, { color: c.muted }]}>1회 → 4회+</Text>
          </View>
        </View>
        {!archived && <Button c={c} label="오늘 남은 실천" icon={remainingOnly ? 'check' : undefined}
          pressed={remainingOnly} tone="outline" onPress={onToggleRemaining} />}
      </View>}
    </View>}
    ListEmptyComponent={<Panel c={c}>
      <Text style={[styles.section, { color: c.ink }]}>{archived ? '보관한 습관이 없어요'
        : remainingOnly && habits.length > 0 ? '오늘 남은 실천이 없어요' : '어떤 습관부터 시작해 볼까요?'}</Text>
      {(!remainingOnly || habits.length === 0 || archived) && <Text style={[styles.bodyText, { color: c.muted }]}>
        {archived ? '습관을 보관하면 이곳에서 기록을 볼 수 있어요.' : '습관을 만들고 해냈어요를 누르면 첫 칸이 채워져요.'}
      </Text>}
    </Panel>}
    renderItem={({ item }) => {
      const accent = habitAccent(isDark, item.color);
      const days = records[item.id] ?? EMPTY_RECORDS;
      const stats = habitStats(item, days, today);
      const count = days.find(record => record.date === today)?.count ?? 0;
      return <Panel c={c} style={s.card}>
        <ActionPressable accessibilityRole="button" accessibilityLabel={`${item.title} 캘린더 열기`}
          onPress={() => onOpen(item.id)} onLongPress={editOrder} style={s.cardHeading}>
          <View aria-hidden style={[s.colorMark, { backgroundColor: accent }]} />
          <Text numberOfLines={2} style={[styles.section, s.cardTitle, { color: c.ink }]}>{item.title}</Text>
          {!archived && primaryId === item.id && <Icon name="star-filled" color={c.primaryStar} size={15} />}
          {!archived && <Text style={[styles.caption, { color: c.muted }]}>오늘 {count}회</Text>}
          <Icon name="chevron-right" color={c.muted} size={17} />
        </ActionPressable>
        <HabitHistoryGraph c={c} isDark={isDark} habit={item} records={days} today={today} onOpen={date => onOpen(item.id, date)} onLongPress={editOrder} />
        <HabitStreaks c={c} currentStreak={stats.currentStreak} bestStreak={stats.bestStreak} />
      </Panel>;
    }} />;
}

const s = StyleSheet.create({
  list: { gap: 12 },
  editor: { flex: 1, minHeight: 0 },
  header: { gap: 13, marginBottom: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  controls: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  legend: { flexDirection: 'row', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 },
  legendGroup: { alignItems: 'center', gap: 3 },
  legendLabel: { fontSize: 11, lineHeight: 16 },
  swatches: { flexDirection: 'row', gap: 3 },
  legendCell: { width: 11, height: 11, borderRadius: 3 },
  card: { paddingTop: 7, paddingBottom: 8, gap: 5 },
  cardHeading: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 45, paddingHorizontal: 2 },
  cardTitle: { flex: 1, minWidth: 0 },
  colorMark: { width: 5, height: 23, borderRadius: 3, flexShrink: 0 },
});
