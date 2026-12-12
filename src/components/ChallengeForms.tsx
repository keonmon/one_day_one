import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import {
  addChallengeReminder, deleteChallengeReminder, listChallengeReminders, setReminderEnabled,
  updateChallengeReminder, type ChallengeReminder,
} from '../data/database';
import { addDays, challengeStats, NO_RECORDS_LABEL, SUCCESS_RATE_BASIS, successRateBasis, type Challenge, type ChallengePlan, type DayRecord } from '../domain/challenge';
import { PLAN_ACTIONS, PLAN_REASONS, PLAN_SITUATIONS, planChoices, planResponse } from '../content/challengePlans';
import { onboardingTitle, type OnboardingPlan } from '../content/onboarding';
import type { ReminderPermission } from '../services/reminderPermission';
import type { ReminderScheduleFailure } from '../services/reminderSchedule';
import { DEFAULT_REMINDER_MESSAGE, listScheduledReminderIds } from '../services/reminders';
import ReminderTimePicker from './ReminderTimePicker';
import { Button, ChallengeStar, Panel, styles, WarmPanel, type Palette } from './ui';

export type ReminderDraft = { time: string; message: string };
export const defaultReminderDraft = (plan?: ChallengePlan): ReminderDraft => ({ time: '20:00', message: plan?.response ?? DEFAULT_REMINDER_MESSAGE });
const errorText = (error: unknown) => error instanceof Error ? error.message : '잠시 후 다시 시도해 주세요.';
const EMPTY_PLAN: ChallengePlan = { reason: '', response: '' };

function normalizePlan(plan?: ChallengePlan) {
  const response = plan?.response.trim();
  return response ? { response, reason: plan?.reason.trim() ?? '' } : undefined;
}

function PermissionGate({ c, permission, onSettings }: { c: Palette; permission: ReminderPermission; onSettings: () => void }) {
  return (
    <>
      <Text style={[styles.caption, { color: c.muted }]}>
        {permission === 'unsupported' ? '웹 미리보기에서는 기기 알림을 설정할 수 없어요.'
          : permission === 'checking' ? '알림 권한을 확인하고 있어요.' : '필요할 때 한 번씩 알려드릴 수 있어요. 원하시면 설정에서 알림을 허용해 주세요.'}
      </Text>
      {permission !== 'unsupported' && <Button c={c} label="권한 설정" icon="settings" onPress={onSettings} />}
    </>
  );
}
function Field({ c, value, onChange, label, multiline = false, placeholder, inputRef, error }: {
  c: Palette; value: string; onChange: (value: string) => void; label: string; multiline?: boolean; placeholder?: string;
  inputRef?: React.Ref<React.ComponentRef<typeof TextInput>>; error?: string;
}) {
  const errorId = React.useId();
  return (
    <View style={{ gap: 6 }}>
      <Text style={[styles.caption, { color: c.muted }]}>{label}</Text>
      <TextInput ref={inputRef} accessibilityLabel={label} value={value} onChangeText={onChange} multiline={multiline}
        {...(Platform.OS === 'web' && error ? { 'aria-invalid': true, 'aria-describedby': errorId } : {})}
        placeholder={placeholder} placeholderTextColor={c.muted}
        maxLength={multiline ? 180 : 60}
        style={[styles.input, { color: c.ink, backgroundColor: c.bg, borderColor: error ? c.danger : c.line }, multiline && s.multiline]} />
      {!!error && <Text nativeID={errorId} accessibilityLiveRegion="polite" style={[styles.caption, { color: c.danger }]}>{error}</Text>}
    </View>
  );
}

function PlanFields({ c, plan, onChange }: { c: Palette; plan: ChallengePlan; onChange: (plan: ChallengePlan) => void }) {
  const [choices, setChoices] = useState(() => planChoices(plan.response));
  const [showText, setShowText] = useState(false);

  function choose(next: typeof choices) {
    setChoices(next);
    const response = planResponse(next.situation, next.action);
    if (response) onChange({ ...plan, response });
  }

  return <>
    <Text style={[styles.caption, { color: c.muted }]}>언제 마음이 흔들리나요?</Text>
    <View style={styles.wrap}>
      {PLAN_SITUATIONS.map((option, i) => <Button key={option.label} c={c} label={option.label}
        selected={choices.situation === i} tone={choices.situation === i ? 'primary' : 'quiet'}
        onPress={() => choose({ ...choices, situation: i })} />)}
    </View>
    <Text style={[styles.caption, { color: c.muted }]}>그때 무엇을 해볼까요?</Text>
    <View style={styles.wrap}>
      {PLAN_ACTIONS.map((option, i) => <Button key={option.label} c={c} label={option.label}
        selected={choices.action === i} tone={choices.action === i ? 'primary' : 'quiet'}
        onPress={() => choose({ ...choices, action: i })} />)}
    </View>
    {!showText && !!plan.response && <Text accessibilityLiveRegion="polite" style={[styles.bodyText, { color: c.ink }]}>
      {plan.response}
    </Text>}
    <Text style={[styles.caption, { color: c.muted }]}>시작한 이유 (선택)</Text>
    <View style={styles.wrap}>
      {PLAN_REASONS.map(reason => <Button key={reason} c={c} label={reason}
        selected={plan.reason === reason} tone={plan.reason === reason ? 'primary' : 'quiet'}
        onPress={() => onChange({ ...plan, reason })} />)}
      <Button c={c} label="이유 선택 안 함" selected={!plan.reason} tone={plan.reason ? 'quiet' : 'primary'}
        onPress={() => onChange({ ...plan, reason: '' })} />
    </View>
    {!showText && !!plan.reason && !PLAN_REASONS.some(reason => reason === plan.reason) && (
      <Text style={[styles.bodyText, { color: c.muted }]}>{plan.reason}</Text>
    )}
    <Button c={c} label={showText ? '문장 입력 닫기' : '직접 쓰기'} onPress={() => setShowText(value => !value)} />
    {showText && <>
      <Field c={c} label="다짐 문장" multiline value={plan.response}
        placeholder="점심을 먹고 생각이 나면, 물 한 잔을 마셔볼게요."
        onChange={response => {
          setChoices(planChoices(response));
          onChange({ ...plan, response });
        }} />
      <Field c={c} label="시작한 이유 (선택)" multiline value={plan.reason}
        placeholder="나와 한 약속을 지켜보고 싶어요."
        onChange={reason => onChange({ ...plan, reason })} />
    </>}
  </>;
}

export function CreateChallenge({ c, isDark, customName, onboardingPlan, existingTitles, onCreate, permission, onSettings }: {
  c: Palette; isDark: boolean; customName: string; existingTitles: string[];
  onboardingPlan?: OnboardingPlan;
  onCreate: (title: string, category: string, reminders: ReminderDraft[], plan?: ChallengePlan) => Promise<void>;
  permission: ReminderPermission; onSettings: () => void;
}) {
  const [title, setTitle] = useState(onboardingPlan ? onboardingTitle(onboardingPlan) : customName);
  const [hasCustomTitle, setHasCustomTitle] = useState(() => onboardingPlan?.goal.category === '나만의 챌린지' && Boolean(onboardingPlan.goal.title));
  const [category, setCategory] = useState(onboardingPlan?.goal.category ?? '나만의 챌린지');
  const [plan, setPlan] = useState<ChallengePlan | undefined>(onboardingPlan);
  const [reminders, setReminders] = useState(() => [{ ...defaultReminderDraft(onboardingPlan), id: 0 }]);
  const [picker, setPicker] = useState<number | 'new' | null>(null);
  const nextReminderId = useRef(1);
  const [error, setError] = useState('');
  const [titleError, setTitleError] = useState('');
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const titleInput = useRef<React.ComponentRef<typeof TextInput>>(null);
  const scroll = useRef<ScrollViewInstance>(null);

  const update = (id: number, patch: Partial<ReminderDraft>) =>
    setReminders(rows => rows.map(row => row.id === id ? { ...row, ...patch } : row));

  function changePlan(next?: ChallengePlan) {
    const before = defaultReminderDraft(normalizePlan(plan)).message;
    const after = defaultReminderDraft(normalizePlan(next)).message;
    setPlan(next);
    if (before !== after) setReminders(rows => rows.map(row => row.message === before ? { ...row, message: after } : row));
  }

  function changeTitle(next: string) {
    setHasCustomTitle(true);
    setTitle(next);
    setTitleError('');
  }

  async function submit() {
    if (saving.current) return;
    const name = title.trim();
    const nameError = !name ? '챌린지 이름을 입력해 주세요.'
      : existingTitles.some(existing => existing.trim().toLowerCase() === name.toLowerCase()) ? '이미 사용 중인 챌린지 이름이에요.' : '';
    setError('');
    if (nameError) {
      setTitleError(nameError);
      scroll.current?.scrollTo({ y: 0, animated: false });
      titleInput.current?.focus();
      return;
    }
    const drafts = permission === 'granted' ? reminders : [];
    if (drafts.some(row => !row.message.trim())) return setError('알림 문구를 입력해 주세요.');
    if (new Set(drafts.map(row => row.time)).size !== drafts.length) return setError('각 알림의 시간을 다르게 설정해 주세요.');
    saving.current = true;
    setBusy(true);
    Keyboard.dismiss();
    try { await onCreate(name, category, drafts.map(({ time, message }) => ({ time, message })), normalizePlan(plan)); }
    catch (cause) { setError(errorText(cause)); }
    finally { saving.current = false; setBusy(false); }
  }

  return (
    <KeyboardAvoidingView style={s.scroll} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView ref={scroll} style={s.scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      <WarmPanel c={c}>
        <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>새 챌린지</Text>
        <Text style={[styles.bodyText, { color: c.muted }]}>오늘부터 이어가고 싶은 일에 이름을 붙여 봐요.</Text>
      </WarmPanel>
      <Panel c={c}>
        <Field c={c} label="챌린지 이름" value={title} onChange={changeTitle} inputRef={titleInput} error={titleError} />
        <View style={styles.wrap}>
          {(['나만의 챌린지', '금연', '금주', '카페인 프리'] as const).map(name => (
            <Button key={name} c={c} label={name} tone={category === name ? 'primary' : 'quiet'} onPress={() => {
              setCategory(name);
              if (!hasCustomTitle) {
                setTitle(name === '나만의 챌린지' ? customName : name);
                setTitleError('');
              }
            }} />
          ))}
        </View>
      </Panel>
      <Panel c={c}>
        <Text style={[styles.section, { color: c.ink }]}>내 다짐 (선택)</Text>
        {plan ? <>
          <PlanFields c={c} plan={plan} onChange={changePlan} />
          <Button c={c} label="다짐 빼기" disabled={busy} onPress={() => changePlan(undefined)} />
        </> : <Button c={c} label="다짐 추가" icon="plus" disabled={busy} onPress={() => changePlan(EMPTY_PLAN)} />}
      </Panel>
      <Panel c={c}>
        <Text style={[styles.section, { color: c.ink }]}>매일 알림</Text>
        {permission !== 'granted' ? <PermissionGate c={c} permission={permission} onSettings={onSettings} /> : <>
        {reminders.length === 0 && <Text style={{ color: c.muted }}>알림 없이 편하게 시작해도 좋아요.</Text>}
        {reminders.map(row => (
          <View key={row.id} style={[s.formRow, { borderColor: c.line }]}>
            <View style={styles.row}>
              <Button c={c} label={`${row.time}  시간 변경`} style={s.flex} disabled={busy} onPress={() => { Keyboard.dismiss(); setPicker(row.id); }} />
              <Button c={c} label="삭제" tone="danger" disabled={busy} onPress={() => setReminders(rows => rows.filter(item => item.id !== row.id))} />
            </View>
            <Field c={c} label="알림 문구" multiline value={row.message} onChange={message => update(row.id, { message })} />
          </View>
        ))}
        <Button c={c} label="알림 추가" icon="plus" disabled={busy} onPress={() => {
          Keyboard.dismiss();
          setPicker('new');
          setError('');
        }} />
        </>}
      </Panel>
    </ScrollView>
      <View style={[s.createFooter, { backgroundColor: c.bg, borderColor: c.line }]}>
        {!!error && <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: c.danger }]}>{error}</Text>}
        <Button c={c} label={busy ? '저장 중…' : '챌린지 시작'} tone="primary" disabled={busy} onPress={submit} />
      </View>
      {permission === 'granted' && picker !== null && (
        <ReminderTimePicker visible initialTime={reminders.find(row => row.id === picker)?.time ?? '20:00'} isDark={isDark}
          onCancel={() => setPicker(null)} onConfirm={time => {
            if (!time) return;
            if (picker === 'new') {
              const draft = { ...defaultReminderDraft(normalizePlan(plan)), time, id: nextReminderId.current++ };
              setReminders(rows => [...rows, draft]);
            } else update(picker, { time });
            setPicker(null);
          }} />
      )}
    </KeyboardAvoidingView>
  );
}

export function ChallengeDetails({ c, isDark, challenge, records, today, primary, onPrimary, onGoal, onDelete, onPlanChange,
  permission, onSettings, reminderScheduleFailures, onReminderSync }: {
  c: Palette; isDark: boolean; challenge: Challenge; records: DayRecord[]; today: string; primary: boolean;
  onPrimary: () => void; onGoal: () => void; onDelete: () => Promise<void>;
  onPlanChange: (id: number, plan?: ChallengePlan) => Promise<void>;
  permission: ReminderPermission; onSettings: () => void;
  reminderScheduleFailures: ReminderScheduleFailure[]; onReminderSync: () => Promise<boolean>;
}) {
  const [reminders, setReminders] = useState<ChallengeReminder[]>([]);
  const [draft, setDraft] = useState<(ReminderDraft & { id?: number }) | null>(null);
  const [planDraft, setPlanDraft] = useState<ChallengePlan | null>(null);
  const [picker, setPicker] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState('');
  const [scheduled, setScheduled] = useState<Set<number> | null>(null);
  const running = useRef(true);
  const stats = challengeStats(challenge, records, today);
  const finalWeek = challenge.status === 'completed'
    ? challengeStats(challenge, records, today, addDays(stats.goalDate, -6))
    : undefined;
  const goalPassed = stats.goalDate < today;
  const canSchedule = permission === 'granted' && challenge.status === 'active' && !goalPassed;

  useEffect(() => {
    let active = true;
    if (permission === 'granted') {
      listScheduledReminderIds().then(ids => { if (active) setScheduled(ids); }).catch(() => { if (active) setScheduled(null); });
    } else setScheduled(null);
    return () => { active = false; };
  }, [permission, challenge.status, reminderScheduleFailures]);

  useEffect(() => {
    let mounted = true;
    listChallengeReminders(challenge.id).then(rows => { if (mounted) setReminders(rows); })
      .catch(error => { if (mounted) setNotice(errorText(error)); })
      .finally(() => { if (mounted) { running.current = false; setBusy(false); } });
    return () => { mounted = false; };
  }, [challenge.id]);

  async function run(work: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setNotice('');
    try { await work(); }
    catch (error) { setNotice(errorText(error)); }
    finally { running.current = false; setBusy(false); }
  }
  async function reload() {
    const rows = await listChallengeReminders(challenge.id);
    setReminders(rows);
    return rows;
  }
  async function syncDevice() {
    if (Platform.OS === 'web') return;
    if (!await onReminderSync()) setNotice('일부 기기 알림을 갱신하지 못했어요. 예약을 다시 시도해 주세요.');
    setScheduled(await listScheduledReminderIds().catch(() => null));
  }
  function saveDraft() {
    if (!draft || !canSchedule) return;
    if (!draft.message.trim()) return setNotice('알림 문구를 입력해 주세요.');
    if (reminders.some(row => row.id !== draft.id && row.time === draft.time)) return setNotice('이미 등록된 시간이에요.');
    void run(async () => {
      if (draft.id === undefined) await addChallengeReminder(challenge.id, draft.time, draft.message);
      else await updateChallengeReminder(draft.id, draft.time, draft.message);
      await reload();
      setDraft(null);
      await syncDevice();
    });
  }

  return (
    <ScrollView style={s.scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      <View style={styles.row}>
        <ChallengeStar c={c} primary={primary} onSelect={challenge.status === 'active' && !busy ? onPrimary : undefined} />
        <Text accessibilityRole="header" style={[styles.title, s.flex, { color: c.ink }]}>{challenge.title}</Text>
      </View>
      <Text style={[styles.caption, { color: c.muted }]}>{challenge.startDate} 시작 · {challenge.targetDays}일 목표</Text>
      {challenge.importedOn && <Text style={[styles.caption, { color: c.muted }]}>이 기기에 가져온 날짜 {challenge.importedOn}</Text>}
      {challenge.status === 'completed' && (
        <Panel c={c} style={[styles.row, { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 7 }]}>
          <Text style={[styles.caption, { color: c.accent, fontWeight: '700' }]}>완료일</Text>
          <Text style={[styles.caption, { color: c.ink, fontWeight: '700' }]}>{stats.goalDate}</Text>
        </Panel>
      )}
      <WarmPanel c={c}>
        <Text style={[styles.caption, { color: c.accent }]}>성공률</Text>
        {stats.denominator ? <>
          <Text style={{ color: c.ink, fontSize: 46, fontWeight: '800' }}>{stats.rate}%</Text>
          <View style={[s.track, { backgroundColor: c.line }]}><View style={{ width: `${stats.rate}%`, height: 6, backgroundColor: c.accent }} /></View>
          <Text style={[styles.caption, { color: c.ink }]}>{successRateBasis(stats)}</Text>
          <Text style={[styles.caption, { color: c.muted }]}>{SUCCESS_RATE_BASIS}</Text>
        </> : <Text style={[styles.section, { color: c.ink }]}>{NO_RECORDS_LABEL}</Text>}
      </WarmPanel>
      <View style={styles.row}>
        {[['연속 성공', `${stats.streak}일`], ['최고 연속 성공', `${stats.bestStreak}일`]].map(([label, value]) => (
          <Panel key={label} c={c} style={{ flex: 1 }}>
            <Text style={[styles.caption, { color: c.muted }]}>{label}</Text>
            <Text style={{ color: c.ink, fontWeight: '800' }}>{value}</Text>
          </Panel>
        ))}
      </View>
      {finalWeek && <Text style={[styles.caption, { color: c.muted }]}>종료 전 7일 · {successRateBasis(finalWeek)}</Text>}
      {challenge.status === 'active' && (
        <Text style={[styles.caption, { color: c.muted }]}>{stats.elapsed}일 차 · 목표일 {stats.goalDate}</Text>
      )}
      <Panel c={c}>
        <Text style={[styles.section, { color: c.ink }]}>내 다짐</Text>
        {planDraft ? <>
          <PlanFields c={c} plan={planDraft} onChange={setPlanDraft} />
          <View style={styles.wrap}>
            <Button c={c} label="취소" disabled={busy} onPress={() => setPlanDraft(null)} />
            <Button c={c} label="다짐 저장" tone="primary" disabled={busy || !planDraft.response.trim()} onPress={() => void run(async () => {
              await onPlanChange(challenge.id, normalizePlan(planDraft));
              setPlanDraft(null);
            })} />
          </View>
        </> : <>
          {challenge.plan && <Text style={[styles.bodyText, { color: c.muted }]}>{challenge.plan.response}</Text>}
          <View style={styles.wrap}>
            <Button c={c} label={challenge.plan ? '다짐 수정' : '다짐 추가'} disabled={busy}
              onPress={() => setPlanDraft(challenge.plan ?? EMPTY_PLAN)} />
            {challenge.plan && <Button c={c} label="다짐 지우기" disabled={busy} onPress={() => void run(() => onPlanChange(challenge.id))} />}
          </View>
        </>}
      </Panel>
      <Panel c={c}>
        <Text style={[styles.section, { color: c.ink }]}>챌린지 알림</Text>
        {permission !== 'granted' && <PermissionGate c={c} permission={permission} onSettings={onSettings} />}
        {permission === 'granted' && challenge.status === 'completed' && (
          <Text style={[styles.caption, { color: c.muted }]}>이 챌린지의 알림은 잠시 쉬어갑니다.</Text>
        )}
        {permission === 'granted' && challenge.status === 'active' && goalPassed && (
          <Text style={[styles.caption, { color: c.muted }]}>목표일이 지나 알림 예약이 끝났어요.</Text>
        )}
        {!busy && reminders.length === 0 && <Text style={[styles.caption, { color: c.muted }]}>아직 알림이 없어요. 필요할 때 추가할 수 있어요.</Text>}
        {reminders.map(row => {
          const failedDates = reminderScheduleFailures.filter(slot => slot.reminderId === row.id && slot.time === row.time && slot.date >= today)
            .map(slot => slot.date);
          const failureSummary = failedDates.slice(0, 3).join(', ');
          const canRetry = canSchedule && row.enabled && (failedDates.length > 0 || (scheduled !== null && !scheduled.has(row.id)));
          return (
            <View key={row.id} style={[s.formRow, { borderColor: c.line }]}>
              <View style={styles.row}>
                <Text style={[styles.section, s.flex, { color: c.ink }]}>{row.time}</Text>
                <Text style={[styles.caption, { color: c.muted }]}>{row.enabled ? '켜짐' : '꺼짐'}</Text>
                <Switch accessibilityLabel={`${row.time} 알림`} value={row.enabled} disabled={busy || !canSchedule}
                  trackColor={{ true: c.accent, false: c.line }} onValueChange={enabled => void run(async () => {
                    await setReminderEnabled(row.id, enabled);
                    await reload();
                    await syncDevice();
                  })} />
              </View>
              <Text style={[styles.caption, { color: c.muted }]}>
                {!row.enabled ? (scheduled?.has(row.id) ? '기기 예약이 남아 있어요' : '예약 꺼짐')
                  : challenge.status === 'completed' ? '완료로 예약 중지'
                  : goalPassed ? '목표일로 예약 종료'
                  : permission !== 'granted' ? '예약 불가 · 권한 확인 필요'
                  : failedDates.length ? `예약 실패 · ${failureSummary}${failedDates.length > 3 ? ` 외 ${failedDates.length - 3}일` : ''}`
                  : !scheduled ? '예약 상태 확인 중 또는 확인 실패'
                  : scheduled.has(row.id) ? '기기 예약 확인됨' : '기기에서 예약되지 않음'}
              </Text>
              <Text style={[styles.bodyText, { color: c.muted }]}>{row.message}</Text>
              <View style={styles.wrap}>
                <Button c={c} label="수정" icon="edit" disabled={busy || !canSchedule} onPress={() => setDraft({ id: row.id, time: row.time, message: row.message })} />
                {canRetry && (
                  <Button c={c} label="예약 다시 시도" icon="refresh" disabled={busy} onPress={() => void run(syncDevice)} />
                )}
                <Button c={c} label="삭제" tone="danger" disabled={busy || !canSchedule} onPress={() => void run(async () => {
                  await deleteChallengeReminder(row.id);
                  await reload();
                  if (draft?.id === row.id) setDraft(null);
                  await syncDevice();
                })} />
              </View>
            </View>
          );
        })}
        {canSchedule && (draft ? (
          <View style={[s.formRow, { borderColor: c.line }]}>
            <Text style={[styles.section, { color: c.ink }]}>{draft.id === undefined ? '새 알림' : '알림 수정'}</Text>
            <Button c={c} label={`${draft.time}  시간 변경`} disabled={busy} onPress={() => { Keyboard.dismiss(); setPicker(true); }} />
            <Field c={c} label="알림 문구" multiline value={draft.message} onChange={message => setDraft({ ...draft, message })} />
            <View style={styles.row}>
              <Button c={c} label="취소" disabled={busy} onPress={() => setDraft(null)} />
              <Button c={c} label="저장" tone="primary" style={s.flex} disabled={busy} onPress={saveDraft} />
            </View>
          </View>
        ) : <Button c={c} label="알림 추가" icon="plus" disabled={busy} onPress={() => setDraft(defaultReminderDraft(challenge.plan))} />)}
        {!!notice && <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: c.muted }]}>{notice}</Text>}
      </Panel>
      {stats.elapsed >= challenge.targetDays && (
        <Button c={c} label={`${challenge.targetDays}일 목표 ${challenge.status === 'completed' ? '완료' : '도달'}`} icon="flag" disabled={busy} onPress={onGoal} />
      )}
      {confirmDelete ? (
        <Panel c={c}>
          <Text style={[styles.bodyText, { color: c.ink }]}>챌린지를 지우면 함께 남긴 기록과 알림도 삭제돼요. 지울까요?</Text>
          <View style={styles.wrap}>
            <Button c={c} label="취소" disabled={busy} onPress={() => setConfirmDelete(false)} />
            <Button c={c} label="챌린지 삭제" tone="danger" disabled={busy} onPress={() => void run(onDelete)} />
          </View>
        </Panel>
      ) : <Button c={c} label="챌린지 삭제" tone="danger" disabled={busy} onPress={() => setConfirmDelete(true)} />}
      {canSchedule && picker && draft && <ReminderTimePicker visible initialTime={draft.time} isDark={isDark} onCancel={() => setPicker(false)}
        onConfirm={time => { if (time) { setDraft({ ...draft, time }); setPicker(false); } }} />}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  scroll: { flex: 1, minHeight: 0 },
  createFooter: { borderTopWidth: 1, paddingHorizontal: 18, paddingVertical: 10, gap: 6 },
  flex: { flex: 1 },
  track: { height: 6, borderRadius: 4, overflow: 'hidden' },
  formRow: { borderTopWidth: 1, paddingTop: 12, gap: 10 },
  multiline: { minHeight: 72, textAlignVertical: 'top' },
});
