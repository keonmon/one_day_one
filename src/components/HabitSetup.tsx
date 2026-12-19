import { t } from '../i18n';
import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { HABIT_EXAMPLE_GROUPS, ONBOARDING_INTRO } from '../content/onboarding';
import { DEFAULT_REMINDER_MESSAGE } from '../content/reminders';
import { DEFAULT_HABIT_COLOR, HABIT_COLORS, type HabitColor } from '../domain/challenge';
import { HabitTitleError, habitTitleIssue, transferTitleKey, type TransferHabit } from '../domain/challengeTransfer';
import type { ReminderPermission } from '../services/reminderPermission';
import { ColorPicker, graphZeroDayColor, habitAccent, practiceShade } from './HabitVisuals';
import { Icon } from './Icon';
import ReminderTimePicker from './ReminderTimePicker';
import { ActionPressable, Button, CONTROL_HEIGHT, Panel, styles, type Palette } from './ui';

type NewHabit = Pick<TransferHabit, 'title' | 'category' | 'color' | 'reminders'>;

const INTRO_GRAPH_COLUMNS = [
  [0, 1, 0, 1, 0, 0, 1], [1, 0, 1, 0, 2, 0, 1], [1, 2, 0, 1, 0, 2, 0], [0, 1, 1, 2, 0, 1, 2],
  [1, 2, 1, 0, 3, 1, 0], [0, 1, 2, 3, 0, 1, 2], [2, 1, 0, 3, 1, 2, 0], [1, 0, 2, 1, 3, 2, 1],
  [2, 3, 1, 0, 2, 4, 1], [1, 2, 3, 2, 4, 1, 0],
];
const PREVIEW_GRID_COLUMNS = [[0, 1, 0], [1, 0, 2], [2, 1, 0], [0, 3, 1], [2, 0, 4]];

function ExampleGraph({ c, isDark, accent, compact = false }: {
  c: Palette; isDark: boolean; accent: string; compact?: boolean;
}) {
  const columns = compact ? PREVIEW_GRID_COLUMNS : INTRO_GRAPH_COLUMNS;
  return <View aria-hidden style={[s.graph, compact && s.smallGraph]}>
    {columns.map((column, index) => <View key={index} style={[s.graphColumn, compact && s.smallGraphColumn]}>
      {column.map((count, row) => <View key={row} style={[s.graphCell, compact && s.smallGraphCell, {
        backgroundColor: count ? practiceShade(c.surface, accent, count) : graphZeroDayColor(isDark),
      }]} />)}
    </View>)}
  </View>;
}

function SetupOption({ c, label, value, swatch, expanded, disabled, onPress, children }: React.PropsWithChildren<{
  c: Palette; label: string; value: string; swatch?: string; expanded: boolean; disabled: boolean; onPress: () => void;
}>) {
  return <View>
    <ActionPressable accessibilityRole="button" accessibilityLabel={`${label}, ${value}`} accessibilityState={{ expanded, disabled }}
      aria-expanded={expanded} disabled={disabled} onPress={onPress} style={s.option}>
      <Text style={[styles.bodyText, s.optionLabel, { color: c.ink }]}>{label}</Text>
      {swatch && <View aria-hidden style={[s.swatch, { backgroundColor: swatch }]} />}
      <Text style={[styles.caption, { color: c.muted }]}>{value}</Text>
      <Icon name={expanded ? 'chevron-up' : 'chevron-down'} color={c.muted} size={15} />
    </ActionPressable>
    {expanded && <View style={s.optionContent}>{children}</View>}
  </View>;
}

export function HabitSetup({ c, isDark, existingTitles, permission, onPermission, onCreate, onboarding, preview, onExit }: {
  c: Palette; isDark: boolean; existingTitles: string[]; permission: ReminderPermission; onPermission: () => Promise<ReminderPermission>;
  onCreate: (habit: NewHabit) => Promise<void>; onboarding: boolean; preview: boolean; onExit: () => void | Promise<void>;
}) {
  const [showIntro, setShowIntro] = useState(onboarding);
  const [title, setTitle] = useState('');
  const [showExamples, setShowExamples] = useState(false);
  const [color, setColor] = useState<HabitColor>(DEFAULT_HABIT_COLOR);
  const [option, setOption] = useState<'color' | 'reminder'>();
  const [reminderTime, setReminderTime] = useState('20:00');
  const [timePicker, setTimePicker] = useState(false);
  const [reminder, setReminder] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [titleError, setTitleError] = useState('');
  const [reminderError, setReminderError] = useState('');
  const locked = useRef(false);
  const scroller = useRef<ScrollViewInstance>(null);
  const nameInput = useRef<React.ComponentRef<typeof TextInput>>(null);
  const accent = habitAccent(isDark, color);
  const colorLabel = t(HABIT_COLORS.find(item => item.id === color)?.label ?? '');
  const reminderEnabled = reminder && permission === 'granted';

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (locked.current) return true;
      if (onboarding && !showIntro) setShowIntro(true);
      else if (!onboarding || preview) void onExit();
      return true;
    });
    return () => subscription.remove();
  }, [onExit, onboarding, preview, showIntro]);

  function showTitleError(message: string) {
    setTitleError(message);
    nameInput.current?.focus();
  }

  function chooseExample(example: string) {
    setTitle(example);
    setTitleError(habitTitleIssue(example, existingTitles));
    setError('');
    if (showExamples) {
      setShowExamples(false);
      scroller.current?.scrollTo({ y: 0, animated: false });
    }
    Keyboard.dismiss();
  }

  function exampleButton(example: { keyword: string; title: string }) {
    const suggestedTitle = t(example.title);
    return <Button key={example.keyword} c={c} label={t(example.keyword)} tone="outline"
      pressed={transferTitleKey(title) === transferTitleKey(suggestedTitle)} disabled={busy}
      style={s.exampleButton} onPress={() => chooseExample(suggestedTitle)} />;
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
      else setReminderError(next === 'error' ? t('알림 상태를 확인하지 못했어요. 다시 시도해 주세요.')
        : t('기기 설정에서 ONE DAY ONE의 알림을 허용해 주세요.'));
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
      else setError(cause instanceof Error ? cause.message : t('다시 시도해 주세요.'));
    }
    finally { locked.current = false; setBusy(false); }
  }

  function accept() {
    if (showIntro) {
      setError('');
      setShowIntro(false);
      return;
    }
    const invalid = habitTitleIssue(title, existingTitles);
    if (invalid) return showTitleError(invalid);
    const category = HABIT_EXAMPLE_GROUPS.find(group => group.examples.some(example => transferTitleKey(t(example.title)) === transferTitleKey(title)))?.category
      ?? '직접 입력';
    Keyboard.dismiss();
    void run(() => onCreate({ title: title.trim(), category, color, reminders: reminderEnabled
      ? [{ time: reminderTime, message: DEFAULT_REMINDER_MESSAGE, enabled: true }] : [] }));
  }

  return <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView key={showIntro ? 'intro' : 'form'} ref={scroller} style={s.flex}
      contentContainerStyle={showIntro ? s.introBody : styles.body} keyboardShouldPersistTaps="handled">
      {showIntro ? <View style={s.intro}>
        <Text accessibilityRole="header" style={[styles.title, s.introTitle, { color: c.ink }]}>{t(ONBOARDING_INTRO.title)}</Text>
        <Text style={[styles.bodyText, s.introDescription, { color: c.muted }]}>{t(ONBOARDING_INTRO.description)}</Text>
        <Panel c={c} style={s.introGraph}>
          <Text accessibilityLabel={t('실천이 쌓인 기여 그래프 예시')} style={[styles.section, { color: c.ink }]}>{t('저녁에 10분 걷기')}</Text>
          <ExampleGraph c={c} isDark={isDark} accent={c.accent} />
        </Panel>
      </View> : <>
        <View style={styles.row}>
          {onboarding && <Button c={c} label="" icon="chevron-left" accessibilityLabel={t('소개로 돌아가기')} disabled={busy}
            onPress={() => { Keyboard.dismiss(); setError(''); setShowIntro(true); }} />}
          <Text accessibilityRole="header" style={[styles.title, s.flex, { color: c.ink }]}>{t('새 습관 만들기')}</Text>
        </View>
        <Panel c={c}>
          <Text style={[styles.section, { color: c.ink }]}>{t('새 습관')}</Text>
          <TextInput ref={nameInput} accessibilityLabel={t('새 습관')} accessibilityHint={titleError || undefined}
            maxLength={60} value={title} editable={!busy}
            onChangeText={value => { setTitle(value); setTitleError(''); setError(''); }}
            placeholder={t('예: 저녁에 10분 걷기')} placeholderTextColor={c.muted}
            style={[styles.input, { color: c.ink, borderColor: titleError ? c.danger : c.line, backgroundColor: c.bg }]} />
          {titleError ? <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: c.danger }]}>{titleError}</Text>
            : <Text style={[styles.caption, { color: c.muted }]}>{t('언제, 얼마나 할지 적으면 실천할 때 기준이 분명해져요.')}</Text>}
          <View style={[s.examples, { borderColor: c.line }]}>
            <View style={styles.wrap}>
              {!showExamples && HABIT_EXAMPLE_GROUPS.flatMap(group => group.examples.slice(0, group.featured).map(exampleButton))}
              <ActionPressable accessibilityRole="button" accessibilityState={{ expanded: showExamples }} aria-expanded={showExamples}
                onPress={() => setShowExamples(value => !value)} disabled={busy} style={s.more}>
                <Text style={[styles.buttonText, { color: c.accent }]}>{showExamples ? t('접기') : t('예시 더 보기')}</Text>
                <Icon name={showExamples ? 'chevron-up' : 'chevron-down'} color={c.accent} size={13} />
              </ActionPressable>
            </View>
            {showExamples && HABIT_EXAMPLE_GROUPS.map(group => <View key={group.category} style={s.exampleGroup}>
              <Text accessibilityRole="header" style={[styles.caption, s.groupLabel, { color: c.muted }]}>{t(group.category)}</Text>
              <View style={styles.wrap}>{group.examples.map(exampleButton)}</View>
            </View>)}
          </View>
        </Panel>
        <Panel c={c} style={styles.row}>
          <View style={[s.flex, s.previewTitle]}>
            <Text style={[styles.caption, { color: c.muted }]}>{t('미리보기')}</Text>
            <View style={styles.row}>
              <View aria-hidden style={[s.swatch, { backgroundColor: accent }]} />
              <Text numberOfLines={2} style={[styles.section, s.flex, { color: c.ink }]}>{title.trim() || t('새 습관')}</Text>
            </View>
          </View>
          <ExampleGraph c={c} isDark={isDark} accent={accent} compact />
        </Panel>
        <Panel c={c} style={s.options}>
          <SetupOption c={c} label={t('색상')} value={colorLabel} swatch={accent} expanded={option === 'color'}
            disabled={busy} onPress={() => setOption(option === 'color' ? undefined : 'color')}>
            <ColorPicker c={c} isDark={isDark} value={color} onChange={setColor} disabled={busy} />
          </SetupOption>
          <View style={{ borderTopWidth: 1, borderColor: c.line }}>
            <SetupOption c={c} label={t('매일 알림')} value={reminderEnabled ? reminderTime : t('꺼짐')} expanded={option === 'reminder'}
              disabled={busy} onPress={() => setOption(option === 'reminder' ? undefined : 'reminder')}>
              <View style={styles.row}>
                <Text style={[styles.bodyText, s.flex, { color: c.ink }]}>{t('실천할 시간에 알림 받기')}</Text>
                <Switch accessibilityLabel={t('매일 알림 받기')} value={reminderEnabled}
                  disabled={busy || permission === 'checking' || permission === 'unsupported'}
                  trackColor={{ true: c.accent, false: c.line }} onValueChange={changeReminder} />
              </View>
              {permission === 'unsupported' && <Text style={[styles.caption, { color: c.muted }]}>
                {preview ? t('미리보기에서는 알림을 예약하지 않아요.') : t('이 환경에서는 알림을 예약할 수 없어요.')}
              </Text>}
              {!!reminderError && permission !== 'granted' && <Text accessibilityLiveRegion="polite"
                style={[styles.caption, { color: c.danger }]}>{reminderError}</Text>}
              {reminderEnabled && <Button c={c} label={t('{0} 알림 시간 변경', reminderTime)} icon="clock"
                disabled={busy} onPress={() => setTimePicker(true)} />}
            </SetupOption>
          </View>
        </Panel>
      </>}
    </ScrollView>
    <View style={[s.footer, { borderColor: c.line, backgroundColor: c.bg }]}>
      {!!error && <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: c.danger }]}>{error}</Text>}
      <Button c={c} label={busy ? t('처리 중…') : showIntro ? t('첫 습관 만들기') : preview ? t('미리보기 닫기') : t('습관 만들기')}
        tone="primary" disabled={busy} onPress={preview && !showIntro ? () => void run(async () => { await onExit(); }) : accept} />
      {showIntro && <Button c={c} label={preview ? t('미리보기 닫기') : t('홈 둘러보기')} tone="outline" disabled={busy}
        onPress={() => void run(async () => { await onExit(); })} />}
    </View>
    {timePicker && <ReminderTimePicker visible initialTime={reminderTime} isDark={isDark} onCancel={() => setTimePicker(false)}
      onConfirm={value => { if (value) setReminderTime(value); setTimePicker(false); }} />}
  </KeyboardAvoidingView>;
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  introBody: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 18, paddingVertical: 28 },
  intro: { gap: 12, alignItems: 'center' },
  introTitle: { textAlign: 'center', fontSize: 36, lineHeight: 44 },
  introDescription: { textAlign: 'center', maxWidth: 300 },
  introGraph: { width: '100%', maxWidth: 342, gap: 14, marginTop: 8 },
  graph: { width: '100%', flexDirection: 'row', gap: 4 },
  graphColumn: { flex: 1, gap: 4 },
  graphCell: { aspectRatio: 1, borderRadius: 4 },
  smallGraph: { width: 53, gap: 2 },
  smallGraphColumn: { gap: 2 },
  smallGraphCell: { borderRadius: 2 },
  examples: { borderTopWidth: 1, gap: 4, marginTop: 2, paddingTop: 8 },
  exampleGroup: { gap: 6, paddingBottom: 8 },
  groupLabel: { fontWeight: '700' },
  exampleButton: { minHeight: CONTROL_HEIGHT.auxiliary, minWidth: CONTROL_HEIGHT.auxiliary, borderRadius: 12, maxWidth: '100%' },
  more: { minHeight: CONTROL_HEIGHT.auxiliary, marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 5, gap: 4 },
  previewTitle: { gap: 4 },
  swatch: { width: 10, height: 10, borderRadius: 5 },
  options: { padding: 0, gap: 0 },
  option: { flexDirection: 'row', alignItems: 'center', minHeight: CONTROL_HEIGHT.action, gap: 8, paddingHorizontal: 15, paddingVertical: 6, borderRadius: 20 },
  optionLabel: { flex: 1, fontWeight: '700' },
  optionContent: { gap: 8, paddingHorizontal: 15, paddingBottom: 14 },
  footer: { paddingHorizontal: 18, paddingVertical: 10, borderTopWidth: 1, gap: 7 },
});
