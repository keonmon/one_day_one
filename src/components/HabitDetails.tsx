import { t, formatDate } from '../i18n';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { addChallengeReminder, deleteChallengeReminder, getArchiveGuideSeen, listChallengeReminders, setReminderEnabled, updateChallengeReminder,
  type ChallengeReminder } from '../data/database';
import { habitRateDates, habitRateHistory, habitStats, isArchived, ratePeriodStart, type DayRecord, type Habit, type HabitColor, type RatePeriod } from '../domain/challenge';
import { DEFAULT_REMINDER_MESSAGE, listScheduledReminderIds } from '../services/reminders';
import { displayReminderMessage, storedReminderMessage } from '../content/reminders';
import type { ReminderPermission } from '../services/reminderPermission';
import type { ReminderScheduleFailure } from '../services/reminderSchedule';
import { DismissibleDialog } from './DismissibleDialog';
import { HabitRateChart, HabitRatePeriodPicker } from './HabitRateChart';
import { HabitBadgeButton, HabitBadgeCollection } from './HabitMilestones';
import { ColorPicker, habitAccent } from './HabitVisuals';
import ReminderTimePicker from './ReminderTimePicker';
import { Button, Panel, styles, type Palette } from './ui';

type ReminderDraft = { id?: number; time: string; message: string };

export function HabitDetails({ c, isDark, habit, records, today, permission, onPermission, onColor, onArchive, onDelete,
  failures, onReminderSync }: {
  c: Palette; isDark: boolean; habit: Habit; records: DayRecord[]; today: string; permission: ReminderPermission;
  onPermission: () => Promise<ReminderPermission>; onColor: (color: HabitColor) => Promise<void>; onArchive: (archive: boolean) => Promise<void>;
  onDelete: () => Promise<void>; failures: ReminderScheduleFailure[]; onReminderSync: () => Promise<boolean>;
}) {
  const [rows, setRows] = useState<ChallengeReminder[]>([]);
  const [scheduled, setScheduled] = useState<Set<number> | null>(null);
  const [draft, setDraft] = useState<ReminderDraft>();
  const [picker, setPicker] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [archiveGuideOpen, setArchiveGuideOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [period, setPeriod] = useState<RatePeriod>('all');
  const [showBadges, setShowBadges] = useState(false);
  const locked = useRef(false);
  const archived = isArchived(habit);
  const canSchedule = permission === 'granted' && !archived && !loading;
  const accent = habitAccent(isDark, habit.color);
  const stats = habitStats(habit, records, today);
  const start = ratePeriodStart(period, today);
  const periodStats = start ? habitStats(habit, records, today, start) : stats;
  const dates = useMemo(() => habitRateDates(start ?? habit.startDate, today), [habit.startDate, start, today]);
  const history = useMemo(() => habitRateHistory(habit, records, dates, today, start), [dates, habit, records, start, today]);

  useEffect(() => {
    let live = true;
    listChallengeReminders(habit.id).then(value => { if (live) setRows(value); })
      .catch(() => { if (live) setNotice(t('알림 설정을 불러오지 못했어요.')); })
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
    catch (error) { setNotice(error instanceof Error ? error.message : t('작업을 완료하지 못했어요. 다시 시도해 주세요.')); }
    finally { locked.current = false; setBusy(false); }
  }

  async function sync() {
    if (!await onReminderSync()) setNotice(t('일부 알림을 갱신하지 못했어요. 설정에서 다시 시도해 주세요.'));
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

  function closeArchiveGuide() {
    if (locked.current) return;
    setArchiveGuideOpen(false);
    setNotice('');
  }

  function requestArchive() {
    void run(async () => {
      if (!archived && !await getArchiveGuideSeen()) {
        setArchiveGuideOpen(true);
        return;
      }
      await onArchive(!archived);
    });
  }

  function saveReminder() {
    if (!canSchedule || !draft) return;
    if (!draft.message.trim()) return setNotice(t('알림 문구를 입력해 주세요.'));
    if (rows.some(row => row.id !== draft.id && row.time === draft.time)) return setNotice(t('이미 등록된 시간이에요.'));
    void run(() => updateReminders(async () => {
      const message = storedReminderMessage(draft.message);
      if (draft.id === undefined) await addChallengeReminder(habit.id, draft.time, message);
      else await updateChallengeReminder(draft.id, draft.time, message);
      setDraft(undefined);
    }));
  }

  return <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
    <Panel c={c}>
      <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>{habit.title}</Text>
      <View style={styles.row}>
        <Text style={[styles.caption, { color: c.muted, flex: 1 }]}>{t('{0} 시작', formatDate(habit.startDate))}
          {archived && ` · ${t('{0}부터 보관', formatDate(habit.archivePeriods.at(-1)?.startDate))}`}</Text>
        <HabitBadgeButton c={c} onPress={() => setShowBadges(true)} />
      </View>
      {habit.importedOn && <Text style={[styles.caption, { color: c.muted }]}>{t('이 기기에 가져온 날짜 {0}', formatDate(habit.importedOn))}</Text>}
      <Text style={[styles.bodyText, { color: c.ink }]}>{t('실천율 {0}', periodStats.rate === null ? t('집계 전') : t('{0}% · {1}/{2}일', periodStats.rate, periodStats.practiced, periodStats.days))}</Text>
      <Text style={[styles.caption, { color: c.muted }]}>{t('현재 연속 {0}일 · 최고 연속 {1}일', stats.currentStreak, stats.bestStreak)}</Text>
    </Panel>
    {showBadges && <HabitBadgeCollection c={c} sources={[{ title: habit.title, stats }]} title={habit.title} onClose={() => setShowBadges(false)} />}
    <Panel c={c}>
      <Text accessibilityRole="header" style={[styles.section, { color: c.ink }]}>{t('실천율 추이')}</Text>
      <HabitRatePeriodPicker c={c} period={period} onPeriod={setPeriod} />
      <HabitRateChart c={c} label={t('{0} 실천율 추이', habit.title)} dates={dates}
        series={[{ id: habit.id, label: habit.title, color: accent, points: history }]} />
    </Panel>
    <Panel c={c}>
      <Text style={[styles.section, { color: c.ink }]}>{t('색상')}</Text>
      <ColorPicker c={c} isDark={isDark} value={habit.color} disabled={busy}
        onChange={value => { if (value !== habit.color) void run(() => onColor(value)); }} />
    </Panel>
    <Panel c={c}>
      <Text style={[styles.section, { color: c.ink }]}>{t('알림')}</Text>
      {permission === 'unsupported' && <Text style={[styles.caption, { color: c.muted }]}>{t('기기 앱에서 알림을 설정할 수 있어요.')}</Text>}
      {permission !== 'unsupported' && permission !== 'granted' && !archived && <Button c={c} label={t('알림 권한 확인')} icon="settings"
        disabled={busy || permission === 'checking'} onPress={() => void run(async () => {
          const next = await onPermission();
          if (next !== 'granted') setNotice(t('기기 설정에서 ONE DAY ONE 알림을 허용해 주세요.'));
        })} />}
      {!loading && rows.length === 0 && <Text style={[styles.caption, { color: c.muted }]}>{t('등록된 알림이 없어요.')}</Text>}
      {rows.map(row => {
        const missed = failures.filter(slot => slot.reminderId === row.id && slot.time === row.time && slot.date >= today);
        const retry = canSchedule && row.enabled && (missed.length > 0 || (scheduled !== null && !scheduled.has(row.id)));
        return <View key={row.id} style={[s.reminder, { borderColor: c.line }]}>
          <View style={styles.row}>
            <Text style={[styles.section, { flex: 1, color: c.ink }]}>{row.time}</Text>
            <Switch accessibilityLabel={t('{0} 알림', row.time)} value={row.enabled} disabled={!canSchedule || busy}
              trackColor={{ true: c.accent, false: c.line }} onValueChange={enabled => void run(() => updateReminders(() => setReminderEnabled(row.id, enabled)))} />
          </View>
          <Text style={[styles.bodyText, { color: c.muted }]}>{displayReminderMessage(row.message)}</Text>
          {missed.length > 0 && canSchedule && <Text style={[styles.caption, { color: c.danger }]}>{t('예약 실패 · {0}{1}', missed.slice(0, 3).map(slot => formatDate(slot.date)).join(', '), missed.length > 3 ? t(' 외 {0}일', missed.length - 3) : '')}</Text>}
          {canSchedule && <View style={styles.wrap}>
            <Button c={c} label={t('수정')} icon="edit" disabled={busy} onPress={() => setDraft({ id: row.id, time: row.time, message: displayReminderMessage(row.message) })} />
            {retry && <Button c={c} label={t('예약 다시 시도')} icon="refresh" disabled={busy} onPress={() => void run(sync)} />}
            <Button c={c} label={t('삭제')} tone="danger" disabled={busy} onPress={() => void run(() => updateReminders(async () => {
              await deleteChallengeReminder(row.id);
              if (draft?.id === row.id) setDraft(undefined);
            }))} />
          </View>}
        </View>;
      })}
      {canSchedule && (draft ? <View style={[s.reminder, { borderColor: c.line }]}>
        <Text style={[styles.section, { color: c.ink }]}>{draft.id === undefined ? t('새 알림') : t('알림 수정')}</Text>
        <Button c={c} label={t('{0} 시간 변경', draft.time)} disabled={busy} onPress={() => { Keyboard.dismiss(); setPicker(true); }} />
        <TextInput accessibilityLabel={t('알림 문구')} value={draft.message} editable={!busy} maxLength={180} multiline
          onChangeText={message => setDraft({ ...draft, message })} style={[styles.input, { color: c.ink, borderColor: c.line }]} />
        <View style={styles.wrap}>
          <Button c={c} label={t('취소')} disabled={busy} onPress={() => setDraft(undefined)} />
          <Button c={c} label={t('알림 저장')} tone="primary" disabled={busy} onPress={saveReminder} />
        </View>
      </View> : <Button c={c} label={t('알림 추가')} icon="plus" disabled={busy} onPress={() => setDraft({ time: '20:00', message: t(DEFAULT_REMINDER_MESSAGE) })} />)}
    </Panel>
    <Panel c={c}>
      <Button c={c} label={archived ? t('보관함에서 꺼내기') : t('보관하기')} icon="archive" disabled={busy}
        onPress={requestArchive} />
      <Button c={c} label={t('습관 삭제')} tone="danger" disabled={busy} onPress={() => {
        setNotice('');
        setConfirmDelete(true);
      }} />
    </Panel>
    {archiveGuideOpen && <DismissibleDialog c={c} busy={busy} onClose={closeArchiveGuide}>
      <View style={styles.wrap}>
        <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>{t('습관을 보관할까요?')}</Text>
      </View>
      <Text style={[styles.bodyText, { color: c.ink }]}>{t('지금까지 쌓아온 기록과 배지는 남아요. 보관하는 동안 새 실천 기록과 알림을 쉬고, 쉬는 날짜는 실천율 집계에서 제외해요. 언제든 다시 시작할 수 있어요.')}</Text>
      <View style={[s.archiveExamples, { backgroundColor: c.soft }]}>
        <Text style={[styles.section, { color: c.ink }]}>{t('이럴 때 보관해 보세요')}</Text>
        <Text style={[styles.bodyText, { color: c.ink }]}>{t('• 습관이 익숙해져 매일 기록할 필요가 없을 때')}</Text>
        <Text style={[styles.bodyText, { color: c.ink }]}>{t('• 여행이나 휴식으로 잠시 쉬고 싶을 때')}</Text>
        <Text style={[styles.bodyText, { color: c.ink }]}>{t('• 새로운 목표를 시작하며 지난 기록을 남겨두고 싶을 때')}</Text>
      </View>
      {!!notice && <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: c.danger }]}>{notice}</Text>}
      <View style={styles.wrap}>
        <Button c={c} label={t('취소')} disabled={busy} onPress={closeArchiveGuide} />
        <Button c={c} label={t('보관하기')} icon="archive" tone="primary" style={{ flex: 1 }} disabled={busy} onPress={() => void run(() => onArchive(true))} />
      </View>
    </DismissibleDialog>}
    {confirmDelete ? <DismissibleDialog c={c} busy={busy} onClose={closeDeleteConfirmation}>
      <Text accessibilityRole="header" style={[styles.section, { color: c.ink }]}>{t('습관을 삭제할까요?')}</Text>
      <Text style={[styles.bodyText, { color: c.ink }]}>{t('‘{0}’의 실천 기록과 메모가 함께 삭제돼요.', habit.title)}</Text>
      {!!notice && <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: c.danger }]}>{notice}</Text>}
      <View style={styles.wrap}>
        <Button c={c} label={t('취소')} disabled={busy} onPress={closeDeleteConfirmation} />
        <Button c={c} label={t('습관 삭제 확인')} tone="danger" disabled={busy} onPress={() => void run(onDelete)} />
      </View>
    </DismissibleDialog> : !archiveGuideOpen && !!notice && <Text accessibilityLiveRegion="polite" style={[styles.bodyText, { color: c.ink }]}>{notice}</Text>}
    {picker && draft && <ReminderTimePicker visible initialTime={draft.time} isDark={isDark} onCancel={() => setPicker(false)}
      onConfirm={time => { if (time) setDraft({ ...draft, time }); setPicker(false); }} />}
  </ScrollView>;
}

const s = StyleSheet.create({
  reminder: { borderTopWidth: 1, paddingTop: 9, gap: 7 },
  archiveExamples: { borderRadius: 14, padding: 12, gap: 6 },
});
