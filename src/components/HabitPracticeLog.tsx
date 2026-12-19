import { t, formatDate } from '../i18n';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated, Easing, FlatList, Keyboard, Platform, ScrollView, StyleSheet, Text, TextInput, View, type LayoutChangeEvent,
} from 'react-native';
import { DismissibleDialog } from './DismissibleDialog';
import type { Habit } from '../domain/challenge';
import { comparePracticeNewest, dateChangeLimitMessage, FREE_DATE_CHANGES, MAX_PRACTICE_NOTE_LENGTH,
  type HabitPractice, type PracticeFields,
} from '../domain/habitPractice';
import { blend, habitAccent } from './HabitVisuals';
import { Icon } from './Icon';
import PracticeDateTimePicker from './PracticeDateTimePicker';
import { ActionPressable, Button, styles, type Palette } from './ui';

export const PRACTICE_ROW_MIN_HEIGHT = 60;
export const PRACTICE_ROW_GAP = 7;
export const PRACTICE_EXIT_MS = 420;
export const PRACTICE_EXIT_DELAY_MS = 100;

export type ExitingPractice = { entry: HabitPractice; ordinal: number; scrollBeforeExit: boolean };

export function practiceRowsWithExits(entries: HabitPractice[], exits: readonly ExitingPractice[]) {
  if (!exits.length) return entries;
  return [...entries, ...exits.map(({ entry }) => entry)].sort(comparePracticeNewest);
}

export function HabitPracticeRow({ c, accent, entry, ordinal, today, title, animate = false, ready = true, exiting = false, reduceMotion = false,
  onEntered, onExited, onEdit }: {
  c: Palette; accent: string; entry: HabitPractice; ordinal: number; today: string; title?: string;
  animate?: boolean; ready?: boolean; exiting?: boolean; reduceMotion?: boolean;
  onEntered: (id: number) => void; onExited: (id: number) => void; onEdit: (id: number) => void;
}) {
  const [entered, setEntered] = useState(!animate || reduceMotion);
  const [height, setHeight] = useState(0);
  const progress = useRef(new Animated.Value(animate && !reduceMotion ? 0 : 1)).current;
  const entering = animate && !entered && !reduceMotion;
  const transitioning = entering || (exiting && !reduceMotion && height > 0);

  useEffect(() => {
    if (!ready) {
      if (exiting) progress.setValue(1);
      return;
    }
    if (exiting && reduceMotion) { onExited(entry.id); return; }
    if (!entering && !exiting) { progress.setValue(1); return; }
    if (!height) return;
    const animation = Animated.timing(progress, {
      toValue: exiting ? 0 : 1,
      duration: exiting ? PRACTICE_EXIT_MS : 620,
      delay: exiting ? PRACTICE_EXIT_DELAY_MS : 0,
      easing: Easing.bezier(0.2, 0.52, 0.27, 1), useNativeDriver: false, isInteraction: false,
    });
    animation.start(({ finished }) => {
      if (!finished) return;
      if (exiting) onExited(entry.id);
      else setEntered(true);
    });
    return () => animation.stop();
  }, [entering, entry.id, exiting, height, onExited, progress, ready, reduceMotion]);

  useEffect(() => {
    if (animate && !entering && !exiting) onEntered(entry.id);
  }, [animate, entering, entry.id, exiting, onEntered]);

  const intensity = 0.94 - 0.57 * 0.76 ** (ordinal - 1);
  const marker = blend(c.surface, accent, intensity);
  const tint = blend(c.surface, accent, 0.07 + intensity * 0.1);
  const leadingTint = blend(c.surface, accent, 0.19 + intensity * 0.34);
  const backgroundImage = `linear-gradient(90deg, ${leadingTint} 0px, ${tint} 22px, ${c.surface} 84%)`;
  const secondaryInk = blend(c.ink, c.muted, 0.82);
  const date = entry.date === today ? t('오늘') : formatDate(entry.date);
  const time = entry.time.slice(0, 5);
  const hidden = entering || exiting;
  return <Animated.View testID={`practice-row-${entry.id}`} pointerEvents={hidden ? 'none' : 'auto'} aria-hidden={hidden}
    accessibilityElementsHidden={hidden} importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'} style={[transitioning && s.transition, transitioning && {
    height: progress.interpolate({ inputRange: [0, 1], outputRange: [0, height] }),
  }]}>
    <Animated.View style={[s.rowContent, transitioning && s.measure, transitioning && {
      opacity: progress.interpolate({ inputRange: [0, 0.08, 0.93, 1], outputRange: [0, 0, 1, 1] }),
      transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }],
    }]} onLayout={event => setHeight(event.nativeEvent.layout.height)}>
      <ActionPressable accessibilityRole="button" tabIndex={hidden ? -1 : undefined}
        accessibilityLabel={[title, date, time, t('이날 {0}번째 실천', ordinal), entry.note || t('한 줄 메모 남기기')].filter(Boolean).join(', ')}
        onPress={hidden ? undefined : () => onEdit(entry.id)} style={[s.entry, { backgroundColor: c.surface, borderColor: c.line, backgroundImage }]}>
        <View pointerEvents="none" aria-hidden style={[s.entryMarker, { backgroundColor: marker }]} />
        <View style={s.when}>
          <Text style={[s.time, { color: c.ink }]}>{time}</Text>
          <Text style={[styles.caption, { color: secondaryInk }]}>{date}</Text>
        </View>
        <View style={s.memo}>
          <View style={s.memoMeta}>
            {!!title && <Text numberOfLines={1} style={[styles.caption, s.memoTitle, { color: secondaryInk }]}>{title}</Text>}
            <Text style={[styles.caption, { color: secondaryInk, flexShrink: 0 }]}>{t('{0}번째', ordinal)}</Text>
          </View>
          <Text numberOfLines={2} style={[styles.bodyText, { color: entry.note ? c.ink : secondaryInk, fontWeight: entry.note ? '600' : '400' }]}>
            {entry.note || t('한 줄 메모 남기기')}
          </Text>
        </View>
        <Icon name="edit" color={secondaryInk} size={16} />
      </ActionPressable>
    </Animated.View>
  </Animated.View>;
}

export function HabitPracticeTimeline({ c, isDark, habits, entries, exits, entryOrdinals, today, newEntryId, reduceMotion, onEntered, onExited, onEdit }: {
  c: Palette; isDark: boolean; habits: Habit[]; entries: HabitPractice[]; entryOrdinals: ReadonlyMap<number, number>;
  exits: readonly ExitingPractice[]; today: string; newEntryId?: number; reduceMotion: boolean;
  onEntered: (id: number) => void; onExited: (id: number) => void; onEdit: (id: number) => void;
}) {
  const [filter, setFilter] = useState<number>();
  const byId = useMemo(() => new Map(habits.map(habit => [habit.id, habit])), [habits]);
  const visible = useMemo(() => practiceRowsWithExits(entries, exits).filter(entry => filter === undefined || entry.habitId === filter), [entries, exits, filter]);
  return <FlatList data={visible} keyExtractor={entry => String(entry.id)} contentContainerStyle={[styles.body, s.timeline]}
    ListHeaderComponent={<View style={s.timelineHeader}>
      <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>{t('실천 타임라인')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filters}>
        <Button c={c} label={t('모든 습관')} compact pressed={filter === undefined} tone="outline"
          onPress={() => setFilter(undefined)} />
        {habits.map(habit => <Button key={habit.id} c={c} label={habit.title} compact
          pressed={filter === habit.id} tone="outline" onPress={() => setFilter(habit.id)} />)}
      </ScrollView>
    </View>}
    ListEmptyComponent={<Text style={[styles.bodyText, { color: c.muted }]}>{t('아직 시간별 실천 기록이 없어요.')}</Text>}
    renderItem={({ item }) => {
      const habit = byId.get(item.habitId);
      if (!habit) return null;
      const exit = exits.find(value => value.entry.id === item.id);
      return <HabitPracticeRow c={c} accent={habitAccent(isDark, habit.color)} entry={item} today={today} title={habit.title}
        ordinal={exit?.ordinal ?? entryOrdinals.get(item.id) ?? 1} animate={item.id === newEntryId} exiting={!!exit}
        reduceMotion={reduceMotion} onEntered={onEntered} onExited={onExited} onEdit={onEdit} />;
    }} />;
}

export function HabitPracticeCancelDialog({ c, onClose, onConfirm }: { c: Palette; onClose: () => void; onConfirm: () => Promise<void> }) {
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const close = () => { if (!locked.current) onClose(); };

  async function confirm() {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    try { await onConfirm(); }
    finally { locked.current = false; setBusy(false); }
  }

  return <DismissibleDialog c={c} onClose={close} busy={busy}>
    <Text accessibilityRole="header" style={[styles.section, { color: c.ink }]}>{t('오늘 실천 1회를 취소할까요?')}</Text>
    <Text style={[styles.bodyText, { color: c.muted }]}>{t('가장 최근 실천 기록을 지워요. 함께 남긴 메모가 있다면 같이 지워져요.')}</Text>
    <View style={styles.wrap}>
      <Button c={c} label={t('닫기')} onPress={close} disabled={busy} />
      <Button c={c} label={t('1회 취소 확인')} tone="danger" onPress={() => void confirm()} disabled={busy} style={s.save} />
    </View>
  </DismissibleDialog>;
}

export function HabitPracticeEditor({ c, isDark, entry, habitStart, today, dateChangesUsed, onClose, onSave, onDelete }: {
  c: Palette; isDark: boolean; entry: HabitPractice; habitStart: string; today: string; dateChangesUsed: number;
  onClose: () => void; onSave: (draft: PracticeFields) => Promise<void>; onDelete: () => Promise<void>;
}) {
  const originalTime = entry.time.slice(0, 5);
  const [date, setDate] = useState(entry.date);
  const [time, setTime] = useState(originalTime);
  const [note, setNote] = useState(entry.note);
  const noteInput = useRef<React.ComponentRef<typeof TextInput>>(null);
  const initialFocusRequested = useRef(false);
  const focusTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const dialogHeight = useRef({ expanded: 0, current: 0 });
  const [picker, setPicker] = useState<'date' | 'time'>();
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  const locked = useRef(false);
  const remaining = Math.max(0, FREE_DATE_CHANGES - dateChangesUsed);
  const field = [styles.input, { color: c.ink, borderColor: c.line, backgroundColor: c.bg }];

  const clearPendingFocus = useCallback(() => {
    clearTimeout(focusTimer.current);
    focusTimer.current = undefined;
  }, []);

  function cancelInitialFocus() {
    initialFocusRequested.current = true;
    clearPendingFocus();
  }

  useEffect(() => {
    const subscription = Platform.OS === 'android'
      ? Keyboard.addListener('keyboardDidShow', clearPendingFocus)
      : undefined;
    return () => {
      subscription?.remove();
      clearPendingFocus();
    };
  }, [clearPendingFocus]);

  function keyboardVisible() {
    const { expanded, current } = dialogHeight.current;
    return Keyboard.isVisible() || (current > 0 && expanded - current > 80);
  }

  function onDialogLayout(event: LayoutChangeEvent) {
    const height = event.nativeEvent.layout.height;
    dialogHeight.current = { expanded: Math.max(dialogHeight.current.expanded, height), current: height };
    if (keyboardVisible()) clearPendingFocus();
  }

  function requestMemoFocus() {
    if (initialFocusRequested.current) return;
    initialFocusRequested.current = true;

    if (Platform.OS === 'web') {
      noteInput.current?.focus();
      return;
    }

    function focusInput(retry: boolean) {
      const input = noteInput.current;
      if (!input || (input.isFocused() && keyboardVisible())) return;

      const request = () => {
        noteInput.current?.focus();
        if (retry) focusTimer.current = setTimeout(() => focusInput(false), 450);
      };

      if (input.isFocused()) {
        // React Native ignores focus() on an already-focused input.
        input.blur();
        focusTimer.current = setTimeout(request, 60);
      } else {
        request();
      }
    }

    // Android's dialog onShow can occur before its window is ready to display the IME.
    if (Platform.OS === 'android') focusTimer.current = setTimeout(() => focusInput(true), 250);
    else focusInput(false);
  }

  async function submit(action: () => Promise<void>, fallback: string) {
    cancelInitialFocus();
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    try { await action(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : fallback); }
    finally { locked.current = false; setBusy(false); }
  }

  function openPicker(mode: 'date' | 'time') {
    cancelInitialFocus();
    Keyboard.dismiss();
    setError('');
    setPicker(mode);
  }

  const close = () => {
    cancelInitialFocus();
    if (!locked.current) onClose();
  };

  return <DismissibleDialog c={c} busy={busy} onClose={close} onShow={requestMemoFocus}
    onLayout={Platform.OS === 'android' ? onDialogLayout : undefined} onRequestClose={() => {
    if (locked.current) return;
    if (picker) setPicker(undefined);
    else if (confirmDelete) setConfirmDelete(false);
    else close();
  }}>
    <View style={styles.row}>
      <Text accessibilityRole="header" style={[styles.section, { color: c.ink, flex: 1 }]}>{t('실천 메모')}</Text>
      <Button c={c} label="" icon="close" accessibilityLabel={t('메모 편집 닫기')} onPress={close} disabled={busy} />
    </View>
    <Text style={[styles.caption, { color: c.muted }]}>{t('한 줄 메모 · 최대 {0}자', MAX_PRACTICE_NOTE_LENGTH)}</Text>
    <TextInput ref={noteInput} accessibilityLabel={t('한 줄 메모')} editable={!busy} value={note}
      autoFocus={Platform.OS === 'web'} showSoftInputOnFocus
      onPressIn={cancelInitialFocus} onChangeText={value => { cancelInitialFocus(); setNote(value); }}
      maxLength={MAX_PRACTICE_NOTE_LENGTH} placeholder={t('오늘의 실천을 짧게 남겨요')} placeholderTextColor={c.muted} style={field} />
    <View style={styles.row}>
      <Text style={[styles.bodyText, { color: c.ink, flex: 1 }]}>{t('실천 시간 · {0}', time)}</Text>
      <Button c={c} label={t('시간 변경')} icon="clock" disabled={busy || Boolean(picker)} onPress={() => openPicker('time')} />
    </View>
    <View style={styles.row}>
      <Text style={[styles.bodyText, { color: c.ink, flex: 1 }]}>{t('실천 날짜 · {0}', formatDate(date))}</Text>
      {remaining > 0 && <Button c={c} label={t('날짜 변경')} icon="calendar" disabled={busy || Boolean(picker)}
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
        setError(t('기기 선택기를 열지 못했어요. 다시 시도해 주세요.'));
      }} />}
    <Text style={[styles.caption, { color: c.muted }]}>{remaining > 0
      ? t('무료 날짜 변경 {0}회 남음', remaining) : dateChangeLimitMessage()}</Text>
    {!!error && <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: c.danger }]}>{error}</Text>}
    {confirmDelete ? <>
      <Text style={[styles.bodyText, { color: c.ink }]}>{t('이 실천 기록과 메모를 삭제할까요? 해당 날짜의 실천 횟수가 1회 줄어요.')}</Text>
      <View style={styles.wrap}>
        <Button c={c} label={t('돌아가기')} disabled={busy} onPress={() => { setConfirmDelete(false); setError(''); }} />
        <Button c={c} label={t('삭제 확인')} tone="danger" disabled={busy}
          onPress={() => void submit(onDelete, t('실천 기록을 삭제하지 못했어요.'))} />
      </View>
    </> : <View style={styles.wrap}>
      <Button c={c} label={t('삭제')} tone="danger" disabled={busy || Boolean(picker)} onPress={() => {
        cancelInitialFocus();
        Keyboard.dismiss();
        setError('');
        setConfirmDelete(true);
      }} />
      <Button c={c} label={t('저장')} tone="primary" disabled={busy || Boolean(picker)} style={s.save}
        onPress={() => void submit(() => onSave({ date, time: time === originalTime ? entry.time : time, note }), t('메모를 저장하지 못했어요.'))} />
    </View>}
  </DismissibleDialog>;
}

const s = StyleSheet.create({
  entry: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 19, paddingRight: 12, paddingVertical: 8, minHeight: PRACTICE_ROW_MIN_HEIGHT, borderRadius: 12,
    borderWidth: 1, overflow: 'hidden' },
  entryMarker: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 5 },
  when: { minWidth: 72 },
  time: { fontSize: 15, lineHeight: 21, fontWeight: '700', fontVariant: ['tabular-nums'] },
  memo: { flex: 1, minWidth: 0 },
  memoMeta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  memoTitle: { flex: 1, minWidth: 0 },
  transition: { overflow: 'hidden' },
  rowContent: { paddingBottom: PRACTICE_ROW_GAP },
  measure: { position: 'absolute', left: 0, right: 0, top: 0 },
  timeline: { gap: 0 },
  timelineHeader: { gap: 10, paddingBottom: 12 },
  filters: { gap: 6, paddingBottom: 2 },
  save: { flex: 1 },
});
