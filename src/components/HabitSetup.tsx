import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { HABIT_CATEGORIES, HABIT_CUES, HABIT_REASONS, ONBOARDING_INTRO } from '../content/onboarding';
import { DEFAULT_REMINDER_MESSAGE } from '../content/reminders';
import { DEFAULT_HABIT_COLOR, type HabitColor } from '../domain/challenge';
import { HabitTitleError, habitTitleIssue, type TransferHabit } from '../domain/challengeTransfer';
import type { ReminderPermission } from '../services/reminderPermission';
import { ColorPicker } from './HabitVisuals';
import ReminderTimePicker from './ReminderTimePicker';
import { Button, Panel, styles, WarmPanel, type Palette } from './ui';

type NewHabit = Pick<TransferHabit, 'title' | 'category' | 'color' | 'reminders'>;

export function HabitSetup({ c, isDark, existingTitles, permission, onPermission, onCreate, onboarding, preview, onExit }: {
  c: Palette; isDark: boolean; existingTitles: string[]; permission: ReminderPermission; onPermission: () => Promise<ReminderPermission>;
  onCreate: (habit: NewHabit) => Promise<void>; onboarding: boolean; preview: boolean; onExit: () => void | Promise<void>;
}) {
  const [step, setStep] = useState(onboarding ? 0 : 1);
  const [category, setCategory] = useState<(typeof HABIT_CATEGORIES)[number]>(HABIT_CATEGORIES[0]);
  const [title, setTitle] = useState<string>(HABIT_CATEGORIES[0].title);
  const [customTitle, setCustomTitle] = useState(false);
  const [reason, setReason] = useState<(typeof HABIT_REASONS)[number]>();
  const [cue, setCue] = useState<(typeof HABIT_CUES)[number]>();
  const [color, setColor] = useState<HabitColor>(DEFAULT_HABIT_COLOR);
  const [time, setTime] = useState<string>();
  const [timePicker, setTimePicker] = useState(false);
  const [reminder, setReminder] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [titleError, setTitleError] = useState('');
  const [reminderError, setReminderError] = useState('');
  const locked = useRef(false);
  const scroller = useRef<ScrollViewInstance>(null);
  const nameInput = useRef<React.ComponentRef<typeof TextInput>>(null);
  const theme = c;
  const reminderTime = time ?? cue?.time ?? '20:00';

  const go = useCallback((next: number) => {
    setError('');
    setStep(next);
    scroller.current?.scrollTo({ y: 0, animated: false });
    Keyboard.dismiss();
  }, []);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (locked.current) return true;
      const firstStep = onboarding ? 0 : 1;
      if (step > firstStep) go(step - 1);
      else if (!onboarding || preview) void onExit();
      return true;
    });
    return () => subscription.remove();
  }, [go, onExit, onboarding, preview, step]);

  function showTitleError(message: string) {
    if (step !== 1) go(1);
    setTitleError(message);
    if (step === 1) nameInput.current?.focus();
  }

  function changeReminder(enabled: boolean) {
    setReminderError('');
    if (!enabled || permission === 'granted') {
      setReminder(enabled);
      return;
    }
    void run(async () => {
      const next = await onPermission();
      if (next === 'granted') setReminder(true);
      else setReminderError(next === 'error' ? '알림 상태를 확인하지 못했어요. 다시 시도해 주세요.'
        : '기기 설정에서 ONE DAY ONE의 알림을 허용해 주세요.');
    });
  }

  async function run(action: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    try { await action(); }
    catch (cause) {
      if (cause instanceof HabitTitleError) showTitleError(cause.message);
      else setError(cause instanceof Error ? cause.message : '다시 시도해 주세요.');
    }
    finally { locked.current = false; setBusy(false); }
  }

  function accept() {
    if (step === 0) return go(1);
    if (step === 2) return go(3);
    const invalid = habitTitleIssue(title, existingTitles);
    if (invalid) return showTitleError(invalid);
    if (step === 1) return go(2);
    Keyboard.dismiss();
    void run(() => onCreate({ title: title.trim(), category: category.id, color, reminders: reminder && permission === 'granted'
      ? [{ time: reminderTime, message: DEFAULT_REMINDER_MESSAGE, enabled: true }] : [] }));
  }

  return <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView ref={scroller} style={s.flex} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      {step === 0 ? <WarmPanel c={theme}>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.ink }]}>{ONBOARDING_INTRO.title}</Text>
        <Text style={[styles.bodyText, { color: theme.muted }]}>{ONBOARDING_INTRO.description}</Text>
      </WarmPanel> : <View style={s.heading}>
        <Text style={[styles.caption, { color: theme.accent }]}>{step}/3</Text>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.ink }]}>
          {step === 1 ? '새 습관 만들기' : step === 2 ? '어떻게 시작하면 좋을까요?' : '내 습관 설정하기'}
        </Text>
      </View>}
      {step === 1 && <Panel c={theme}>
        <Text style={[styles.section, { color: theme.ink }]}>어떤 습관을 만들고 싶어요?</Text>
        <View style={styles.wrap}>
          {HABIT_CATEGORIES.map(option => <Button key={option.id} c={theme} label={option.id} pressed={option.id === category.id}
            tone={option.id === category.id ? 'primary' : 'outline'} onPress={() => {
              setCategory(option);
              if (!customTitle) setTitle(option.title);
              if (option.id === '직접 입력') nameInput.current?.focus();
              setTitleError('');
            }} />)}
        </View>
        <Text style={[styles.caption, { color: theme.muted }]}>습관 이름</Text>
        <TextInput ref={nameInput} accessibilityLabel="습관 이름" accessibilityHint={titleError || undefined}
          autoFocus={Boolean(titleError)} maxLength={60} value={title} editable={!busy}
          onChangeText={value => { setTitle(value); setCustomTitle(true); setTitleError(''); }}
          placeholder="예: 잠들기 전에 책 한 쪽 읽기" placeholderTextColor={theme.muted}
          style={[styles.input, { color: theme.ink, borderColor: titleError ? theme.danger : theme.line, backgroundColor: theme.bg }]} />
        {!!titleError && <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: theme.danger }]}>{titleError}</Text>}
      </Panel>}
      {step === 2 && <>
        <Panel c={theme}>
          <Text style={[styles.section, { color: theme.ink }]}>왜 이 습관을 시작하고 싶어요?</Text>
          {HABIT_REASONS.map(option => <Button key={option.label} c={theme} label={option.label} pressed={reason === option}
            tone={reason === option ? 'primary' : 'outline'} onPress={() => setReason(reason === option ? undefined : option)} />)}
          {reason && <Text accessibilityLiveRegion="polite" style={[styles.bodyText, { color: theme.muted }]}>{reason.tip}</Text>}
        </Panel>
        <Panel c={theme}>
          <Text style={[styles.section, { color: theme.ink }]}>언제 한 번 해보기 좋을까요?</Text>
          <View style={styles.row}>
            <Text style={[styles.bodyText, { color: theme.ink, flex: 1 }]}>매일 알림</Text>
            <Switch accessibilityLabel="매일 알림" value={reminder && permission === 'granted'}
              disabled={busy || permission === 'checking' || permission === 'unsupported'}
              trackColor={{ true: theme.accent, false: theme.line }} onValueChange={changeReminder} />
          </View>
          {permission === 'unsupported' && <Text style={[styles.caption, { color: theme.muted }]}>
            {preview ? '미리보기에서는 알림을 예약하지 않아요.' : '이 환경에서는 알림을 예약할 수 없어요.'}
          </Text>}
          {!!reminderError && permission !== 'granted' && <Text accessibilityLiveRegion="polite"
            style={[styles.caption, { color: theme.danger }]}>{reminderError}</Text>}
          {HABIT_CUES.map(option => <Button key={option.label} c={theme} label={option.label} pressed={cue === option}
            tone={cue === option ? 'primary' : 'outline'} onPress={() => { setCue(cue === option ? undefined : option); setTime(undefined); }} />)}
          {permission !== 'unsupported' && (reminder && permission === 'granted'
            ? <Button c={theme} label={`${reminderTime} 알림 시간 변경`} icon="clock"
              disabled={busy} onPress={() => setTimePicker(true)} />
            : <Text style={[styles.caption, { color: theme.muted }]}>알림을 켜면 고른 시간대에 맞춰 시각을 제안해요.</Text>)}
        </Panel>
        <WarmPanel c={theme}>
          <Text style={[styles.section, { color: theme.ink }]}>첫 실천을 작게 정해 보세요</Text>
          <Text style={[styles.bodyText, { color: theme.muted }]}>{category.smallStep}</Text>
        </WarmPanel>
      </>}
      {step === 3 && <>
        <Panel c={theme}>
          <Text style={[styles.section, { color: theme.ink }]}>{title.trim()}</Text>
          <Text style={[styles.caption, { color: theme.muted }]}>그래프와 캘린더에 사용할 색상</Text>
          <ColorPicker c={theme} isDark={isDark} value={color} onChange={setColor} disabled={busy} />
        </Panel>
      </>}
    </ScrollView>
    <View style={[s.footer, { borderColor: theme.line, backgroundColor: theme.bg }]}>
      {!!error && <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: theme.danger }]}>{error}</Text>}
      <View style={styles.row}>
        {step === 0 || (onboarding && step === 1) ? <Button c={theme} label={preview ? '닫기' : '나중에'} disabled={busy}
          onPress={() => void run(async () => { await onExit(); })} /> : <Button c={theme} label="이전" disabled={busy} onPress={() => step === 1 ? onExit() : go(step - 1)} />}
        <Button c={theme} label={busy ? '처리 중…' : step === 3 ? preview ? '미리보기 닫기' : '습관 시작하기' : step === 0 ? '첫 습관 만들기' : step === 2 && !reason && !cue && !reminder ? '건너뛰기' : '다음'}
          tone="primary" disabled={busy} onPress={accept} style={s.flex} />
      </View>
    </View>
    {timePicker && <ReminderTimePicker visible initialTime={reminderTime} isDark={isDark} onCancel={() => setTimePicker(false)}
      onConfirm={value => { if (value) setTime(value); setTimePicker(false); }} />}
  </KeyboardAvoidingView>;
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  heading: { gap: 4, paddingVertical: 2 },
  footer: { paddingHorizontal: 18, paddingVertical: 10, borderTopWidth: 1, gap: 7 },
});
