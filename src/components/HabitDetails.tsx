import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { addChallengeReminder, deleteChallengeReminder, listChallengeReminders, setReminderEnabled, updateChallengeReminder,
  type ChallengeReminder } from '../data/database';
import { habitRateDates, habitRateHistory, habitStats, isArchived, ratePeriodStart, type DayRecord, type Habit, type HabitColor, type RatePeriod } from '../domain/challenge';
import { DEFAULT_REMINDER_MESSAGE, listScheduledReminderIds } from '../services/reminders';
import type { ReminderPermission } from '../services/reminderPermission';
import type { ReminderScheduleFailure } from '../services/reminderSchedule';
import { DismissibleDialog } from './DismissibleDialog';
import { HabitRateChart, HabitRatePeriodPicker } from './HabitRateChart';
import { HabitBadgeButton, HabitBadgeCollection } from './HabitMilestones';
import { ColorPicker, habitPalette } from './HabitVisuals';
import ReminderTimePicker from './ReminderTimePicker';
import { Button, Panel, styles, type Palette } from './ui';

type ReminderDraft = { id?: number; time: string; message: string };

export function HabitDetails({ c, isDark, habit, records, today, permission, onPermission, onColor, onArchive, onDelete,
  failures, onReminderSync, primary, onPrimary }: {
  c: Palette; isDark: boolean; habit: Habit; records: DayRecord[]; today: string; permission: ReminderPermission;
  onPermission: () => Promise<ReminderPermission>; onColor: (color: HabitColor) => Promise<void>; onArchive: (archive: boolean) => Promise<void>;
  onDelete: () => Promise<void>; failures: ReminderScheduleFailure[]; onReminderSync: () => Promise<boolean>;
  primary: boolean; onPrimary: () => Promise<void>;
}) {
  const [rows, setRows] = useState<ChallengeReminder[]>([]);
  const [scheduled, setScheduled] = useState<Set<number> | null>(null);
  const [draft, setDraft] = useState<ReminderDraft>();
  const [picker, setPicker] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [period, setPeriod] = useState<RatePeriod>('all');
  const [showBadges, setShowBadges] = useState(false);
  const locked = useRef(false);
  const archived = isArchived(habit);
  const canSchedule = permission === 'granted' && !archived && !loading;
  const theme = habitPalette(c, isDark, habit.color);
  const stats = habitStats(habit, records, today);
  const start = ratePeriodStart(period, today);
  const dates = useMemo(() => habitRateDates(start ?? habit.startDate, today), [habit.startDate, start, today]);
  const history = useMemo(() => habitRateHistory(habit, records, dates, today, start), [dates, habit, records, start, today]);

  useEffect(() => {
    let live = true;
    listChallengeReminders(habit.id).then(value => { if (live) setRows(value); })
      .catch(() => { if (live) setNotice('알림 설정을 불러오지 못했어요.'); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [habit.id]);

  useEffect(() => {
    let live = true;
    if (permission === 'granted') {
      void listScheduledReminderIds().then(value => { if (live) setScheduled(value); })
        .catch(() => { if (live) setScheduled(null); });
    } else setScheduled(null);
    return () => { live = false; };
  }, [permission, failures, archived]);

  async function run(action: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setNotice('');
    try { await action(); }
    catch (error) { setNotice(error instanceof Error ? error.message : '작업을 완료하지 못했어요. 다시 시도해 주세요.'); }
    finally { locked.current = false; setBusy(false); }
  }

  async function sync() {
    if (!await onReminderSync()) setNotice('일부 알림을 갱신하지 못했어요. 설정에서 다시 시도해 주세요.');
  }

  async function updateReminders(action: () => Promise<void>) {
    await action();
    setRows(await listChallengeReminders(habit.id));
    await sync();
  }

  function closeDeleteConfirmation() {
    if (locked.current) return;
    setConfirmDelete(false);
    setNotice('');
  }

  function saveReminder() {
    if (!canSchedule || !draft) return;
    if (!draft.message.trim()) return setNotice('알림 문구를 입력해 주세요.');
    if (rows.some(row => row.id !== draft.id && row.time === draft.time)) return setNotice('이미 등록된 시간이에요.');
    void run(() => updateReminders(async () => {
      if (draft.id === undefined) await addChallengeReminder(habit.id, draft.time, draft.message);
      else await updateChallengeReminder(draft.id, draft.time, draft.message);
      setDraft(undefined);
    }));
  }

  return <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
    <Panel c={theme}>
      <View style={styles.row}>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.ink, flex: 1 }]}>{habit.title}</Text>
        <HabitBadgeButton c={theme} onPress={() => setShowBadges(true)} />
      </View>
      <Text style={[styles.caption, { color: theme.muted }]}>{habit.startDate} 시작{archived ? ' · 보관 중' : ''}</Text>
      {habit.importedOn && <Text style={[styles.caption, { color: theme.muted }]}>이 기기에 가져온 날짜 {habit.importedOn}</Text>}
      <Text style={[styles.bodyText, { color: theme.ink }]}>실천율 {stats.rate === null ? '집계 전' : `${stats.rate}% · ${stats.practiced}/${stats.days}일`}</Text>
      <Text style={[styles.caption, { color: theme.muted }]}>현재 연속 {stats.currentStreak}일 · 최고 연속 {stats.bestStreak}일</Text>
    </Panel>
    {showBadges && <HabitBadgeCollection c={theme} sources={[{ title: habit.title, stats }]} title={habit.title} onClose={() => setShowBadges(false)} />}
    <Panel c={theme}>
      <Text accessibilityRole="header" style={[styles.section, { color: theme.ink }]}>실천율 추이</Text>
      <HabitRatePeriodPicker c={theme} period={period} onPeriod={setPeriod} />
      <HabitRateChart c={theme} label={habit.title + ' 실천율 추이'} dates={dates}
        series={[{ id: habit.id, label: habit.title, color: theme.accent, points: history }]} />
    </Panel>
    <Panel c={theme}>
      <Text style={[styles.section, { color: theme.ink }]}>습관 색상</Text>
      <ColorPicker c={theme} isDark={isDark} value={habit.color} disabled={busy}
        onChange={value => { if (value !== habit.color) void run(() => onColor(value)); }} />
    </Panel>
    <Panel c={theme}>
      <Text style={[styles.section, { color: theme.ink }]}>습관 알림</Text>
      {archived && <Text style={[styles.caption, { color: theme.muted }]}>보관 중에는 알림을 쉬어요.</Text>}
      {permission === 'unsupported' && <Text style={[styles.caption, { color: theme.muted }]}>기기 앱에서 알림을 설정할 수 있어요.</Text>}
      {permission !== 'unsupported' && permission !== 'granted' && !archived && <Button c={theme} label="알림 권한 확인" icon="settings"
        disabled={busy || permission === 'checking'} onPress={() => void run(async () => {
          const next = await onPermission();
          if (next !== 'granted') setNotice('기기 설정에서 ONE DAY ONE 알림을 허용해 주세요.');
        })} />}
      {!loading && rows.length === 0 && <Text style={[styles.caption, { color: theme.muted }]}>등록된 알림이 없어요.</Text>}
      {rows.map(row => {
        const missed = failures.filter(slot => slot.reminderId === row.id && slot.time === row.time && slot.date >= today);
        const retry = canSchedule && row.enabled && (missed.length > 0 || (scheduled !== null && !scheduled.has(row.id)));
        return <View key={row.id} style={[s.reminder, { borderColor: theme.line }]}>
          <View style={styles.row}>
            <Text style={[styles.section, { flex: 1, color: theme.ink }]}>{row.time}</Text>
            <Switch accessibilityLabel={`${row.time} 알림`} value={row.enabled} disabled={!canSchedule || busy}
              trackColor={{ true: theme.accent, false: theme.line }} onValueChange={enabled => void run(() => updateReminders(() => setReminderEnabled(row.id, enabled)))} />
          </View>
          <Text style={[styles.bodyText, { color: theme.muted }]}>{row.message}</Text>
          {missed.length > 0 && canSchedule && <Text style={[styles.caption, { color: theme.danger }]}>
            예약 실패 · {missed.slice(0, 3).map(slot => slot.date).join(', ')}{missed.length > 3 ? ` 외 ${missed.length - 3}일` : ''}
          </Text>}
          {canSchedule && <View style={styles.wrap}>
            <Button c={theme} label="수정" icon="edit" disabled={busy} onPress={() => setDraft({ id: row.id, time: row.time, message: row.message })} />
            {retry && <Button c={theme} label="예약 다시 시도" icon="refresh" disabled={busy} onPress={() => void run(sync)} />}
            <Button c={theme} label="삭제" tone="danger" disabled={busy} onPress={() => void run(() => updateReminders(async () => {
              await deleteChallengeReminder(row.id);
              if (draft?.id === row.id) setDraft(undefined);
            }))} />
          </View>}
        </View>;
      })}
      {canSchedule && (draft ? <View style={[s.reminder, { borderColor: theme.line }]}>
        <Text style={[styles.section, { color: theme.ink }]}>{draft.id === undefined ? '새 알림' : '알림 수정'}</Text>
        <Button c={theme} label={`${draft.time} 시간 변경`} disabled={busy} onPress={() => { Keyboard.dismiss(); setPicker(true); }} />
        <TextInput accessibilityLabel="알림 문구" value={draft.message} editable={!busy} maxLength={180} multiline
          onChangeText={message => setDraft({ ...draft, message })} style={[styles.input, { color: theme.ink, borderColor: theme.line }]} />
        <View style={styles.wrap}>
          <Button c={theme} label="취소" disabled={busy} onPress={() => setDraft(undefined)} />
          <Button c={theme} label="알림 저장" tone="primary" disabled={busy} onPress={saveReminder} />
        </View>
      </View> : <Button c={theme} label="알림 추가" icon="plus" disabled={busy} onPress={() => setDraft({ time: '20:00', message: DEFAULT_REMINDER_MESSAGE })} />)}
    </Panel>
    <Panel c={theme}>
      {!archived && <View style={styles.wrap}>
        <Button c={theme} label={primary ? '대표 습관' : '대표로 설정'} icon="star" disabled={busy || primary} onPress={() => void run(onPrimary)} />
      </View>}
      <Button c={theme} label={archived ? '보관함에서 꺼내기' : '보관하기'} icon="bookmark" disabled={busy}
        onPress={() => void run(() => onArchive(!archived))} />
      <Button c={theme} label="습관 삭제" tone="danger" disabled={busy} onPress={() => {
        setNotice('');
        setConfirmDelete(true);
      }} />
    </Panel>
    {confirmDelete ? <DismissibleDialog c={theme} busy={busy} onClose={closeDeleteConfirmation}>
      <Text accessibilityRole="header" style={[styles.section, { color: theme.ink }]}>습관을 삭제할까요?</Text>
      <Text style={[styles.bodyText, { color: theme.ink }]}>‘{habit.title}’의 실천 기록과 메모가 함께 삭제돼요.</Text>
      {!!notice && <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: theme.danger }]}>{notice}</Text>}
      <View style={styles.wrap}>
        <Button c={theme} label="취소" disabled={busy} onPress={closeDeleteConfirmation} />
        <Button c={theme} label="습관 삭제 확인" tone="danger" disabled={busy} onPress={() => void run(onDelete)} />
      </View>
    </DismissibleDialog> : !!notice && <Text accessibilityLiveRegion="polite" style={[styles.bodyText, { color: theme.ink }]}>{notice}</Text>}
    {picker && draft && <ReminderTimePicker visible initialTime={draft.time} isDark={isDark} onCancel={() => setPicker(false)}
      onConfirm={time => { if (time) setDraft({ ...draft, time }); setPicker(false); }} />}
  </ScrollView>;
}

const s = StyleSheet.create({ reminder: { borderTopWidth: 1, paddingTop: 9, gap: 7 } });
