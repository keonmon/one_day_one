import React, { useRef, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { buildOnboardingPlan, needsOnboardingTitle, ONBOARDING_QUESTIONS, onboardingTitle, type OnboardingPlan } from '../content/onboarding';
import { Pager, type PagerHandle } from './Pager';
import { ActionPressable, Button, styles, WarmPanel, type Palette } from './ui';

type Props = {
  c: Palette;
  width: number;
  onFinish: (plan?: OnboardingPlan, start?: boolean) => Promise<void>;
  preview?: boolean;
};

export function Onboarding({ c, width, onFinish, preview = false }: Props) {
  const pager = useRef<PagerHandle>(null);
  const completing = useRef(false);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [customTitle, setCustomTitle] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const last = ONBOARDING_QUESTIONS.length;
  const needsTitle = needsOnboardingTitle(answers[0]);
  const plan = buildOnboardingPlan(answers, customTitle);
  const missing = ONBOARDING_QUESTIONS.findIndex((_, i) => answers[i] === undefined || (i === 0 && needsTitle && !customTitle.trim()));

  async function finish(plan?: OnboardingPlan, start = false) {
    if (completing.current) return;
    completing.current = true;
    setBusy(true);
    setError('');
    try { await onFinish(plan, start); }
    catch (cause) { setError(cause instanceof Error ? cause.message : '진행 상태를 저장하지 못했어요. 다시 시도해 주세요.'); }
    finally { completing.current = false; setBusy(false); }
  }

  const pages = ONBOARDING_QUESTIONS.map((question, step) => (
    <ScrollView key={question.title} nestedScrollEnabled keyboardShouldPersistTaps="handled" style={s.scroll} contentContainerStyle={s.content}>
      <View style={s.intro}>
        <Text accessibilityRole="header" style={[s.title, { color: c.ink }]}>{question.title}</Text>
        <Text style={[styles.bodyText, { color: c.muted }]}>{question.description}</Text>
      </View>
      {step === 0 && needsTitle && (
        <View style={s.customGoal}>
          <Text style={[styles.section, { color: c.ink }]}>무엇을 실천할까요?</Text>
          <TextInput
            accessibilityLabel="무엇을 실천할까요?"
            placeholder="예: 저녁에 10분 걷기"
            placeholderTextColor={c.muted}
            value={customTitle}
            onChangeText={setCustomTitle}
            maxLength={60}
            returnKeyType="done"
            editable={!busy}
            style={[styles.input, { color: c.ink, backgroundColor: c.surface, borderColor: c.line }]}
          />
        </View>
      )}
      <View style={s.options}>
        {question.options.map((label, option) => {
          const selected = answers[step] === option;
          return (
            <ActionPressable key={label} accessibilityRole="radio" accessibilityState={{ checked: selected }} aria-checked={selected}
              onPress={() => setAnswers(previous => ({ ...previous, [step]: option }))}
              style={[s.option, { backgroundColor: selected ? c.soft : c.surface, borderColor: selected ? c.accent : c.line }]}>
              <View style={[s.radio, { borderColor: selected ? c.accent : c.line }]}>
                {selected && <View style={[s.radioDot, { backgroundColor: c.accent }]} />}
              </View>
              <Text style={[styles.bodyText, s.optionLabel, { color: c.ink }]}>{label}</Text>
            </ActionPressable>
          );
        })}
      </View>
    </ScrollView>
  ));
  pages.push(
    <ScrollView key="plan" nestedScrollEnabled style={s.scroll} contentContainerStyle={s.content}>
      <View style={s.intro}>
        <Text accessibilityRole="header" style={[s.title, { color: c.ink }]}>오늘, 이렇게 시작해요</Text>
        <Text style={[styles.bodyText, { color: c.muted }]}>
          {plan ? '오늘부터 30일 동안, 홈에서 하루씩 기록해 봐요.' : '앞의 질문에 답하면 여기에서 내 계획을 확인할 수 있어요.'}
        </Text>
      </View>
      {plan && <>
        <WarmPanel c={c} style={s.plan}>
          <Text style={[styles.caption, { color: c.accent }]}>나의 첫 챌린지</Text>
          <Text style={[styles.title, { color: c.ink }]}>{onboardingTitle(plan)}</Text>
          <Text style={[styles.bodyText, { color: c.muted }]}>{plan.reason}</Text>
          <View style={[s.response, { borderTopColor: c.line }]}>
            <Text style={[styles.caption, { color: c.accent }]}>흔들리는 순간의 약속</Text>
            <Text style={[styles.section, { color: c.ink }]}>{plan.response}</Text>
          </View>
        </WarmPanel>
        <Text style={[styles.bodyText, { color: c.muted }]}>
          마음대로 안 된 날도 그대로 남겨요. 챌린지를 다시 시작하지 않아도 다음 날 이어갈 수 있어요.
        </Text>
      </>}
    </ScrollView>,
  );

  return (
    <>
      <View style={[styles.toolbar, s.toolbar]}>
        <Text style={[s.brand, { color: c.ink }]}>ONE DAY ONE</Text>
        <Button c={c} label={preview ? '미리보기 닫기' : '건너뛰기'} disabled={busy} onPress={() => void finish()} />
      </View>
      <View style={s.progress}>
        <Text style={[styles.caption, { color: c.accent }]}>{index === last ? '나의 계획' : `질문 ${index + 1} / ${last}`}</Text>
        <View style={s.segments} accessible={false}>
          {pages.map((page, i) => <View key={page.key} style={[s.segment, { backgroundColor: i <= index ? c.accent : c.line }]} />)}
        </View>
      </View>
      <Pager ref={pager} width={width} onPage={setIndex} scrollEnabled={!busy}>
        {pages}
      </Pager>
      <View style={s.footer}>
        {!!error && <Text accessibilityLiveRegion="polite" style={{ color: c.danger }}>{error}</Text>}
        {index === last && plan && <Button c={c} label={preview ? '이 다짐으로 새 챌린지' : '챌린지 설정'}
          disabled={busy} onPress={() => void finish(plan)} />}
        <View style={styles.row}>
          {index > 0 && <Button c={c} label="이전" disabled={busy} onPress={() => pager.current?.goTo(index - 1)} />}
          {index < last ? (
            <Button c={c} label={index === last - 1 ? '내 계획 보기' : '다음'} tone="primary" style={s.flex}
              disabled={busy || missing === index || answers[index] === undefined} onPress={() => {
                Keyboard.dismiss();
                pager.current?.goTo(index + 1);
              }} />
          ) : (
            <Button c={c} label={!plan ? '남은 질문에 답하기' : preview ? '설정으로 돌아가기' : busy ? '저장 중…' : '이 계획으로 시작'}
              tone="primary" style={s.flex} disabled={busy} onPress={() => {
                if (plan) void finish(preview ? undefined : plan, !preview);
                else pager.current?.goTo(missing);
              }} />
          )}
        </View>
      </View>
    </>
  );
}

const s = StyleSheet.create({
  toolbar: { flexWrap: 'wrap' },
  brand: { fontSize: 13, fontWeight: '800', letterSpacing: 1.7 },
  progress: { paddingHorizontal: 22, paddingTop: 10, gap: 8 },
  segments: { flexDirection: 'row', gap: 6 },
  segment: { height: 4, borderRadius: 2, flex: 1 },
  scroll: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 22, paddingVertical: 24, gap: 22 },
  intro: { gap: 10 },
  title: { fontSize: 34, fontWeight: '800', letterSpacing: -1 },
  options: { gap: 9 },
  customGoal: { gap: 6 },
  option: { minHeight: 54, borderWidth: 1, borderRadius: 15, paddingHorizontal: 14, paddingVertical: 10,
    flexDirection: 'row', alignItems: 'center', gap: 12 },
  optionLabel: { flex: 1, fontWeight: '700' },
  radio: { width: 21, height: 21, borderWidth: 1.5, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 9, height: 9, borderRadius: 5 },
  plan: { gap: 8 },
  response: { borderTopWidth: 1, paddingTop: 13, marginTop: 5, gap: 7 },
  footer: { paddingHorizontal: 22, paddingVertical: 14, gap: 10 },
  flex: { flex: 1 },
});
