import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated, Easing, FlatList, Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Habit } from '../domain/challenge';
import { DATE_CHANGE_LIMIT_MESSAGE, FREE_DATE_CHANGES, MAX_PRACTICE_NOTE_LENGTH, type HabitPractice, type PracticeFields } from '../domain/habitPractice';
import { blend, habitPalette } from './HabitVisuals';
import { Icon } from './Icon';
import PracticeDateTimePicker from './PracticeDateTimePicker';
import { ActionPressable, Button, Panel, styles, type Palette } from './ui';

export function HabitPracticeRow({ c, entry, ordinal, today, title, animate = false, reduceMotion = false, onEntered, onEdit }: {
  c: Palette; entry: HabitPractice; ordinal: number; today: string; title?: string;
  animate?: boolean; reduceMotion?: boolean; onEntered: (id: number) => void; onEdit: (id: number) => void;
}) {
  const [entered, setEntered] = useState(!animate || reduceMotion);
  const [height, setHeight] = useState(0);
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (entered || reduceMotion || !height) return;
    const animation = Animated.timing(progress, {
      toValue: 1, duration: 620, easing: Easing.bezier(0.2, 0.52, 0.27, 1), useNativeDriver: false, isInteraction: false,
    });
    animation.start(({ finished }) => { if (finished) setEntered(true); });
    return () => animation.stop();
  }, [entered, height, progress, reduceMotion]);

  useEffect(() => {
    if (animate && (entered || reduceMotion)) onEntered(entry.id);
  }, [animate, entered, entry.id, onEntered, reduceMotion]);

  const intensity = 0.94 - 0.57 * 0.76 ** (ordinal - 1);
  const marker = blend(c.surface, c.accent, intensity);
  const tint = blend(c.surface, c.accent, 0.07 + intensity * 0.1);
  const backgroundImage = 'linear-gradient(90deg, ' + tint + ', ' + c.surface + ' 64%)';
  const secondaryInk = blend(c.ink, c.muted, 0.82);
  const date = entry.date === today ? '오늘' : entry.date;
  const time = entry.time.slice(0, 5);
  const row = <ActionPressable accessibilityRole="button"
    accessibilityLabel={[title, date, time, entry.note || '한 줄 메모 남기기'].filter(Boolean).join(', ')}
    onPress={() => onEdit(entry.id)} style={[s.entry, { backgroundColor: c.surface, borderColor: c.line, backgroundImage }]}>
    <View pointerEvents="none" aria-hidden style={[s.entryMarker, { backgroundColor: marker }]} />
    <View style={s.when}>
      <Text style={[s.time, { color: c.ink }]}>{time}</Text>
      <Text style={[styles.caption, { color: secondaryInk }]}>{date}</Text>
    </View>
    <View style={s.memo}>
      {!!title && <Text numberOfLines={1} style={[styles.caption, { color: secondaryInk }]}>{title}</Text>}
      <Text numberOfLines={1} style={[styles.bodyText, { color: entry.note ? c.ink : secondaryInk, fontWeight: entry.note ? '600' : '400' }]}>
        {entry.note || '한 줄 메모 남기기'}
      </Text>
    </View>
    <Icon name="edit" color={secondaryInk} size={16} />
  </ActionPressable>;
  if (entered || reduceMotion) return row;
  return <Animated.View style={[s.entering, {
    height: progress.interpolate({ inputRange: [0, 1], outputRange: [0, height] }),
  }]}>
    <Animated.View style={[s.measure, {
      opacity: progress.interpolate({ inputRange: [0, 0.08, 0.93, 1], outputRange: [0, 0, 1, 1] }),
      transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }],
    }]} onLayout={event => setHeight(event.nativeEvent.layout.height)}>{row}</Animated.View>
  </Animated.View>;
}

export function HabitPracticeTimeline({ c, isDark, habits, entries, entryOrdinals, today, newEntryId, reduceMotion, onEntered, onEdit }: {
  c: Palette; isDark: boolean; habits: Habit[]; entries: HabitPractice[]; entryOrdinals: ReadonlyMap<number, number>;
  today: string; newEntryId?: number; reduceMotion: boolean; onEntered: (id: number) => void; onEdit: (id: number) => void;
}) {
  const [filter, setFilter] = useState<number>();
  const byId = useMemo(() => new Map(habits.map(habit => [habit.id, habit])), [habits]);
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
        ordinal={entryOrdinals.get(item.id) ?? 1} animate={item.id === newEntryId} reduceMotion={reduceMotion}
        onEntered={onEntered} onEdit={onEdit} />;
    }} />;
}

export function HabitPracticeEditor({ c, isDark, entry, habitStart, today, dateChangesUsed, onClose, onSave }: {
  c: Palette; isDark: boolean; entry: HabitPractice; habitStart: string; today: string; dateChangesUsed: number;
  onClose: () => void; onSave: (draft: PracticeFields) => Promise<void>;
}) {
  const originalTime = entry.time.slice(0, 5);
  const [date, setDate] = useState(entry.date);
  const [time, setTime] = useState(originalTime);
  const [note, setNote] = useState(entry.note);
  const [picker, setPicker] = useState<'date' | 'time'>();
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
    try { await onSave({ date, time: time === originalTime ? entry.time : time, note }); }
    catch (cause) { setError(cause instanceof Error ? cause.message : '메모를 저장하지 못했어요.'); }
    finally { locked.current = false; setBusy(false); }
  }

  function openPicker(mode: 'date' | 'time') {
    Keyboard.dismiss();
    setError('');
    setPicker(mode);
  }

  return <Modal transparent visible animationType="fade" onRequestClose={() => {
    if (picker) setPicker(undefined);
    else if (!locked.current) onClose();
  }}>
    <SafeAreaView style={[s.overlay, { backgroundColor: c.overlay }]}>
      <KeyboardAvoidingView style={s.keyboard} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.dialogBody}>
          <Panel c={c} style={s.editor}>
            <Text accessibilityRole="header" style={[styles.section, { color: c.ink }]}>실천 메모</Text>
            <Text style={[styles.caption, { color: c.muted }]}>한 줄 메모 · 최대 {MAX_PRACTICE_NOTE_LENGTH}자</Text>
            <TextInput accessibilityLabel="한 줄 메모" editable={!busy} value={note} onChangeText={setNote}
              maxLength={MAX_PRACTICE_NOTE_LENGTH} placeholder="오늘의 실천을 짧게 남겨요" placeholderTextColor={c.muted} style={field} />
            <View style={styles.row}>
              <Text style={[styles.bodyText, { color: c.ink, flex: 1 }]}>실천 시간 · {time}</Text>
              <Button c={c} label="시간 변경" icon="clock" disabled={busy || Boolean(picker)} onPress={() => openPicker('time')} />
            </View>
            <View style={styles.row}>
              <Text style={[styles.bodyText, { color: c.ink, flex: 1 }]}>실천 날짜 · {date}</Text>
              {remaining > 0 && <Button c={c} label="날짜 변경" icon="calendar" disabled={busy || Boolean(picker)}
                onPress={() => openPicker('date')} />}
            </View>
            {picker && <PracticeDateTimePicker key={picker} c={c} isDark={isDark} mode={picker}
              value={picker === 'date' ? date : time} minimumDate={habitStart} maximumDate={today}
              onConfirm={value => {
                if (picker === 'date') setDate(value);
                else setTime(value);
                setPicker(undefined);
              }}
              onCancel={() => setPicker(undefined)} onError={() => {
                setPicker(undefined);
                setError('기기 선택기를 열지 못했어요. 다시 시도해 주세요.');
              }} />}
            <Text style={[styles.caption, { color: c.muted }]}>{remaining > 0
              ? `무료 날짜 변경 ${remaining}회 남음` : DATE_CHANGE_LIMIT_MESSAGE}</Text>
            {!!error && <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: c.danger }]}>{error}</Text>}
            <View style={styles.wrap}>
              <Button c={c} label="닫기" onPress={onClose} disabled={busy || Boolean(picker)} />
              <Button c={c} label="저장" tone="primary" onPress={() => void save()} disabled={busy || Boolean(picker)} style={s.save} />
            </View>
          </Panel>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}

const s = StyleSheet.create({
  entry: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 15, paddingRight: 12, paddingVertical: 8, minHeight: 52, borderRadius: 12,
    borderWidth: 1, overflow: 'hidden' },
  entryMarker: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4 },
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
