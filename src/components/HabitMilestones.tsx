import React, { useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View, useWindowDimensions, type ImageSourcePropType } from 'react-native';
import { earnedHabitBadges, HABIT_BADGES, type BadgeStats, type HabitBadge } from '../domain/habitBadges';
import { DismissibleDialog } from './DismissibleDialog';
import { ActionPressable, Button, styles, type Palette } from './ui';

const ART: Record<HabitBadge['id'], { image: ImageSourcePropType; meaning: string }> = {
  'first-step': { image: require('../../assets/habit-badges/first-step.png'), meaning: '한 번의 실천이 남긴 첫 발자국이에요.' },
  'days-2': { image: require('../../assets/habit-badges/days-2.png'), meaning: '두 발판은 시작한 날과 그다음에 이어간 날이에요.' },
  'days-7': { image: require('../../assets/habit-badges/days-7.png'), meaning: '일곱 조각이 한 주의 리듬을 만들어요.' },
  'practice-10': { image: require('../../assets/habit-badges/practice-10.png'), meaning: '직접 해낸 열 번의 하루를 빛나는 점으로 이었어요.' },
  'days-30': { image: require('../../assets/habit-badges/days-30.png'), meaning: '한 달 동안 다진 토대 위에 깃발을 꽂았어요.' },
  'days-60': { image: require('../../assets/habit-badges/days-60.png'), meaning: '두 달의 시간이 맞물려 하나의 고리가 되었어요.' },
  'days-90': { image: require('../../assets/habit-badges/days-90.png'), meaning: '세 달 동안 자라난 세 잎이 하나의 새순을 이뤄요.' },
  'days-100': { image: require('../../assets/habit-badges/days-100.png'), meaning: '백 일의 시간이 첫 봉우리에 닿았어요.' },
  'days-200': { image: require('../../assets/habit-badges/days-200.png'), meaning: '반복한 날들이 단단한 중심을 만들고 그 둘레를 돌아요.' },
  'days-300': { image: require('../../assets/habit-badges/days-300.png'), meaning: '백 일씩 세 차례 쌓은 실천이 세 개의 결정으로 자랐어요.' },
  'days-365': { image: require('../../assets/habit-badges/days-365.png'), meaning: '네 계절을 지나 쌓인 시간이 한 해의 왕관이 되었어요.' },
};

type BadgeSource = { title: string; stats: BadgeStats };
type CollectedBadge = { badge: HabitBadge; habits: string[] };

function badgeLabel(badge: HabitBadge) {
  if (badge.id === 'first-step') return '첫 걸음';
  if (badge.basis === 'practiced') return `해냈어요 ${badge.days}일`;
  return badge.days === 7 ? '일주일 달성' : `${badge.days}일 달성`;
}

function badgeCondition(badge: HabitBadge) {
  if (badge.id === 'first-step') return '이 습관의 첫 해냈어요를 기록했어요.';
  if (badge.basis === 'practiced') return `해냈어요를 한 번 이상 누른 날이 누적 ${badge.days}일이에요.`;
  return `누적 진행일 ${badge.days}일에 도달했어요.`;
}

function BadgeGrid({ badges, compact = false, onSelect }: {
  badges: CollectedBadge[]; compact?: boolean; onSelect: (badge: CollectedBadge) => void;
}) {
  return <View testID="habit-badge-grid" style={[s.grid, compact && s.compact]}>
    {badges.map(item => <ActionPressable key={item.badge.id} testID={`habit-badge-${item.badge.id}`}
      accessibilityRole="button" accessibilityLabel={`${badgeLabel(item.badge)} 배지 설명`}
      onPress={() => onSelect(item)} style={s.tile}>
      <Image accessible={false} aria-hidden resizeMode="contain" source={ART[item.badge.id].image} style={s.tileImage} />
    </ActionPressable>)}
  </View>;
}

function BadgeDetail({ c, item }: { c: Palette; item: CollectedBadge }) {
  const { badge, habits } = item;
  return <View style={s.detail}>
    <Image accessible={false} aria-hidden resizeMode="contain" source={ART[badge.id].image} style={s.hero} />
    <Text accessibilityRole="header" style={[styles.title, { color: c.ink, textAlign: 'center' }]}>{badgeLabel(badge)}</Text>
    <Text style={[styles.bodyText, { color: c.muted, textAlign: 'center' }]}>{ART[badge.id].meaning}</Text>
    <Text style={[styles.caption, { color: c.muted, textAlign: 'center' }]}>{badgeCondition(badge)}</Text>
    <View style={[s.recipients, { borderTopColor: c.line }]}>
      <Text accessibilityRole="header" style={[styles.section, { color: c.ink }]}>배지를 받은 습관</Text>
      <View style={styles.wrap}>
        {habits.map(habit => <Text key={habit} style={[s.habitName, { backgroundColor: c.soft, color: c.ink }]}>{habit}</Text>)}
      </View>
    </View>
  </View>;
}

export function HabitMilestones({ c, stats, title }: { c: Palette; stats: BadgeStats; title: string }) {
  const [selected, setSelected] = useState<CollectedBadge>();
  const earned = earnedHabitBadges(stats).map(badge => ({ badge, habits: [title] }));
  if (!earned.length) return null;
  const dismiss = () => setSelected(undefined);

  return <>
    <BadgeGrid badges={earned} compact onSelect={setSelected} />
    {selected && <DismissibleDialog c={c} onClose={dismiss}>
      <BadgeDetail c={c} item={selected} />
      <Button c={c} label="닫기" onPress={dismiss} />
    </DismissibleDialog>}
  </>;
}

export function HabitBadgeCollection({ c, sources, title, onClose }: {
  c: Palette; sources: readonly BadgeSource[]; title: string; onClose: () => void;
}) {
  const [selection, setSelection] = useState<CollectedBadge>();
  const { height } = useWindowDimensions();
  const byBadge = new Map<HabitBadge['id'], string[]>();
  for (const source of sources) {
    for (const badge of earnedHabitBadges(source.stats)) {
      const habits = byBadge.get(badge.id);
      if (habits) habits.push(source.title);
      else byBadge.set(badge.id, [source.title]);
    }
  }
  const earned = [...HABIT_BADGES].reverse().flatMap(badge => {
    const habits = byBadge.get(badge.id);
    return habits ? [{ badge, habits }] : [];
  });
  const back = () => setSelection(undefined);

  return <DismissibleDialog c={c} onClose={onClose} onRequestClose={selection ? back : onClose}>
    <View style={styles.row}>
      {selection && <Button c={c} label="" icon="chevron-left" accessibilityLabel="배지 목록으로" onPress={back} />}
      <View style={s.grow}>
        <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>받은 배지</Text>
        <Text style={[styles.caption, { color: c.muted }]}>{title} · {earned.length}종</Text>
      </View>
      <Button c={c} label="" icon="close" accessibilityLabel="받은 배지 닫기" onPress={onClose} />
    </View>
    {earned.length ? <ScrollView key={selection?.badge.id ?? 'collection'} nestedScrollEnabled style={{ maxHeight: Math.round(height * 0.64) }}>
      {selection ? <BadgeDetail c={c} item={selection} /> : <BadgeGrid badges={earned} onSelect={setSelection} />}
    </ScrollView> : <Text style={[styles.bodyText, { color: c.muted }]}>아직 받은 배지가 없어요. 처음 해냈어요를 기록하면 첫 걸음 배지를 받아요.</Text>}
  </DismissibleDialog>;
}

export function HabitStreaks({ c, currentStreak, bestStreak }: { c: Palette; currentStreak: number; bestStreak: number }) {
  return <View style={styles.wrap}>
    <Text style={[styles.caption, { color: c.ink }]}>연속 실천 {currentStreak}일</Text>
    <Text style={[styles.caption, { color: c.ink }]}>최고 연속 실천 {bestStreak}일</Text>
  </View>;
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', width: '100%' },
  compact: { maxWidth: 220 },
  tile: { width: '25%', aspectRatio: 1, minHeight: 44, padding: 3, borderRadius: 12 },
  tileImage: { width: '100%', height: '100%' },
  hero: { width: 138, height: 138 },
  detail: { alignItems: 'center', gap: 6, paddingBottom: 5 },
  grow: { flex: 1, minWidth: 0, gap: 3 },
  recipients: { alignSelf: 'stretch', borderTopWidth: 1, marginTop: 4, paddingTop: 10, gap: 6 },
  habitName: { paddingVertical: 5, paddingHorizontal: 9, borderRadius: 9, fontSize: 12, fontWeight: '700' },
});
