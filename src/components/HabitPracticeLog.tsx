import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated, Easing, FlatList, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { DayRecord, Habit } from '../domain/challenge';
import { FREE_DATE_CHANGES, MAX_PRACTICE_NOTE_LENGTH, type HabitPractice, type PracticeFields } from '../domain/habitPractice';
import { dayTextColor, habitPalette, practiceShade } from './HabitVisuals';
import { Icon } from './Icon';
import { ActionPressable, Button, Panel, styles, type Palette } from './ui';

export function HabitPracticeRow({ c, entry, count, today, title, animate = false, reduceMotion = false, onEdit }: {
  c: Palette; entry: HabitPractice; count: number; today: string; title?: string;
  animate?: boolean; reduceMotion?: boolean; onEdit: (id: number) => void;
}) {
  const [entered, setEntered] = useState(!animate || reduceMotion);
  const [height, setHeight] = useState(0);
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (entered || reduceMotion || !height) return;
    const animation = Animated.timing(progress, {
      toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: false, isInteraction: false,
    });
    animation.start(({ finished }) => { if (finished) setEntered(true); });
    return () => animation.stop();
  }, [entered, height, progress, reduceMotion]);

  const background = practiceShade(c, count);
  const ink = dayTextColor(background);
  const date = entry.date === today ? '오늘' : entry.date;
  const time = entry.time.slice(0, 5);
  const row = <ActionPressable accessibilityRole="button"
    accessibilityLabel={[title, date, time, entry.note || '한 줄 메모 남기기'].filter(Boolean).join(', ')}
    onPress={() => onEdit(entry.id)} style={[s.entry, { backgroundColor: background }]}>
    <View style={s.when}>
      <Text style={[s.time, { color: ink }]}>{time}</Text>
      <Text style={[styles.caption, { color: ink }]}>{date}</Text>
    </View>
    <View style={s.memo}>
      {!!title && <Text numberOfLines={1} style={[styles.caption, { color: ink }]}>{title}</Text>}
      <Text numberOfLines={1} style={[styles.bodyText, { color: ink, fontWeight: entry.note ? '600' : '400' }]}>
        {entry.note || '한 줄 메모 남기기'}
      </Text>
    </View>
    <Icon name="edit" color={ink} size={16} />
  </ActionPressable>;
  if (entered || reduceMotion) return row;
  return <Animated.View style={[s.entering, {
    opacity: progress, height: progress.interpolate({ inputRange: [0, 1], outputRange: [0, height] }),
  }]}>
    <View style={s.measure} onLayout={event => setHeight(event.nativeEvent.layout.height)}>{row}</View>
  </Animated.View>;
}

export function HabitPracticeTimeline({ c, isDark, habits, entries, records, today, onEdit }: {
  c: Palette; isDark: boolean; habits: Habit[]; entries: HabitPractice[]; records: Record<number, DayRecord[]>;
  today: string; onEdit: (id: number) => void;
}) {
  const [filter, setFilter] = useState<number>();
  const byId = useMemo(() => new Map(habits.map(habit => [habit.id, habit])), [habits]);
  const counts = useMemo(() => new Map(Object.entries(records).map(([id, days]) =>
    [Number(id), new Map(days.map(day => [day.date, day.count]))])), [records]);
  const visible = useMemo(() => entries.filter(entry => filter === undefined || entry.habitId === filter), [entries, filter]);
  return <FlatList data={visible} keyExtractor={entry => String(entry.id)} contentContainerStyle={[styles.body, s.timeline]}
    ItemSeparatorComponent={() => <View style={s.separator} />}
    ListHeaderComponent={<View style={s.timelineHeader}>
      <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>실천 타임라인</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filters}>
        <Button c={c} label="모든 습관" pressed={filter === undefined} tone={filter === undefined ? 'primary' : 'outline'}
          onPress={() => setFilter(undefined)} />
        {habits.map(habit => <Button key={habit.id} c={habitPalette(c, isDark, habit.color)} label={habit.title}
          pressed={filter === habit.id} tone={filter === habit.id ? 'primary' : 'outline'} onPress={() => setFilter(habit.id)} />)}
      </ScrollView>
    </View>}
    ListEmptyComponent={<Text style={[styles.bodyText, { color: c.muted }]}>아직 시간별 실천 기록이 없어요.</Text>}
    renderItem={({ item }) => {
      const habit = byId.get(item.habitId);
      if (!habit) return null;
      return <HabitPracticeRow c={habitPalette(c, isDark, habit.color)} entry={item} today={today} title={habit.title}
        count={counts.get(item.habitId)?.get(item.date) ?? 1} onEdit={onEdit} />;
    }} />;
}

export function HabitPracticeEditor({ c, entry, today, dateChangesUsed, onClose, onSave }: {
  c: Palette; entry: HabitPractice; today: string; dateChangesUsed: number;
  onClose: () => void; onSave: (draft: PracticeFields) => Promise<void>;
}) {
  const originalTime = entry.time.slice(0, 5);
  const [date, setDate] = useState(entry.date);
  const [time, setTime] = useState(originalTime);
  const [note, setNote] = useState(entry.note);
  const [changeDate, setChangeDate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const locked = useRef(false);
  const remaining = Math.max(0, FREE_DATE_CHANGES - dateChangesUsed);
  const field = [styles.input, { color: c.ink, borderColor: c.line, backgroundColor: c.bg }];

  async function save() {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    try { await onSave({ date, time: time.trim() === originalTime ? entry.time : time, note }); }
    catch (cause) { setError(cause instanceof Error ? cause.message : '메모를 저장하지 못했어요.'); }
    finally { locked.current = false; setBusy(false); }
  }

  return <Modal transparent visible animationType="fade" onRequestClose={() => { if (!locked.current) onClose(); }}>
    <SafeAreaView style={[s.overlay, { backgroundColor: c.overlay }]}>
      <KeyboardAvoidingView style={s.keyboard} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.dialogBody}>
          <Panel c={c} style={s.editor}>
            <Text accessibilityRole="header" style={[styles.section, { color: c.ink }]}>실천 메모</Text>
            <Text style={[styles.caption, { color: c.muted }]}>한 줄 메모 · 최대 {MAX_PRACTICE_NOTE_LENGTH}자</Text>
            <TextInput accessibilityLabel="한 줄 메모" editable={!busy} value={note} onChangeText={setNote}
              maxLength={MAX_PRACTICE_NOTE_LENGTH} placeholder="오늘의 실천을 짧게 남겨요" placeholderTextColor={c.muted} style={field} />
            <Text style={[styles.caption, { color: c.muted }]}>실천 시간 · 24시간제 HH:MM</Text>
            <TextInput accessibilityLabel="실천 시간" editable={!busy} value={time} onChangeText={value => { setTime(value); setError(''); }}
              placeholder="08:30" placeholderTextColor={c.muted} maxLength={5} style={field} />
            <View style={styles.row}>
              <Text style={[styles.bodyText, { color: c.ink, flex: 1 }]}>실천 날짜 · {entry.date}</Text>
              {remaining > 0 && <Button c={c} label={changeDate ? '날짜 유지' : '날짜 변경'} disabled={busy} onPress={() => {
                if (changeDate) setDate(entry.date);
                setChangeDate(value => !value);
                setError('');
              }} />}
            </View>
            {changeDate && remaining > 0 && <TextInput accessibilityLabel="변경할 실천 날짜" editable={!busy}
              value={date} onChangeText={value => { setDate(value); setError(''); }} placeholder={today}
              placeholderTextColor={c.muted} maxLength={10} style={field} />}
            <Text style={[styles.caption, { color: c.muted }]}>{remaining > 0
              ? `무료 날짜 변경 ${remaining}회 남음 · YYYY-MM-DD`
              : '무료 날짜 변경 10회를 모두 사용했어요. 추가 변경은 유료 기능 연결 후 이용할 수 있어요.'}</Text>
            {!!error && <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: c.danger }]}>{error}</Text>}
            <View style={styles.wrap}>
              <Button c={c} label="닫기" onPress={onClose} disabled={busy} />
              <Button c={c} label="저장" tone="primary" onPress={() => void save()} disabled={busy} style={s.save} />
            </View>
          </Panel>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}

const s = StyleSheet.create({
  entry: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8, minHeight: 52, borderRadius: 12 },
  when: { minWidth: 72 },
  time: { fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
  memo: { flex: 1, minWidth: 0 },
  entering: { overflow: 'hidden' },
  measure: { position: 'absolute', left: 0, right: 0, top: 0 },
  timeline: { gap: 0 },
  timelineHeader: { gap: 10, paddingBottom: 12 },
  filters: { gap: 6, paddingBottom: 2 },
  separator: { height: 7 },
  overlay: { flex: 1 },
  keyboard: { flex: 1 },
  dialogBody: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 18 },
  editor: { width: '100%', maxWidth: 440 },
  save: { flex: 1 },
});
