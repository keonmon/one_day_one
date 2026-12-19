import { t } from '../i18n';
import React, { useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View, useWindowDimensions, type ImageSourcePropType, type ImageStyle } from 'react-native';
import { earnedHabitBadges, HABIT_BADGES, type BadgeStats, type HabitBadge, type HabitBadgeId } from '../domain/habitBadges';
import { DismissibleDialog } from './DismissibleDialog';
import { GoalConfetti } from './RecordConfetti';
import { ActionPressable, Button, CONTROL_HEIGHT, styles, type Palette } from './ui';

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

const LOCKED_ART: Record<HabitBadgeId, ImageSourcePropType> = {
  'first-step': require('../../assets/habit-badges/locked/first-step.png'),
  'days-2': require('../../assets/habit-badges/locked/days-2.png'),
  'days-7': require('../../assets/habit-badges/locked/days-7.png'),
  'practice-10': require('../../assets/habit-badges/locked/practice-10.png'),
  'days-30': require('../../assets/habit-badges/locked/days-30.png'),
  'days-60': require('../../assets/habit-badges/locked/days-60.png'),
  'days-90': require('../../assets/habit-badges/locked/days-90.png'),
  'days-100': require('../../assets/habit-badges/locked/days-100.png'),
  'days-200': require('../../assets/habit-badges/locked/days-200.png'),
  'days-300': require('../../assets/habit-badges/locked/days-300.png'),
  'days-365': require('../../assets/habit-badges/locked/days-365.png'),
};

type BadgeSource = { title: string; stats: BadgeStats };
type CollectedBadge = { badge: HabitBadge; habits: string[] };

function badgeLabel(badge: HabitBadge) {
  if (badge.id === 'first-step') return t('첫 걸음');
  if (badge.basis === 'practiced') return t('해냈어요 {0}일', badge.days);
  return badge.days === 7 ? t('일주일 달성') : t('{0}일 달성', badge.days);
}

function badgeCondition(badge: HabitBadge) {
  if (badge.id === 'first-step') return t('이 습관에 해냈어요를 처음 기록하면 받을 수 있어요.');
  if (badge.basis === 'practiced') return t('해냈어요를 한 번 이상 기록한 날이 누적 {0}일이면 받을 수 있어요.', badge.days);
  return t('이 습관의 누적 진행일이 {0}일에 도달하면 받을 수 있어요.', badge.days);
}

function BadgeArt({ badge, earned = true, style }: { badge: HabitBadge; earned?: boolean; style: ImageStyle }) {
  return <Image accessible={false} aria-hidden resizeMode="contain" style={[style, !earned && s.locked]}
    source={earned ? ART[badge.id].image : LOCKED_ART[badge.id]} />;
}

function BadgeGrid({ badges, onSelect }: {
  badges: CollectedBadge[]; onSelect: (badge: CollectedBadge) => void;
}) {
  return <View testID="habit-badge-grid" style={s.grid}>
    {badges.map(item => <ActionPressable key={item.badge.id} testID={`habit-badge-${item.badge.id}`}
      accessibilityRole="button" accessibilityLabel={t('{0} 배지, {1}', badgeLabel(item.badge), item.habits.length ? t('획득') : t('미획득'))}
      onPress={() => onSelect(item)} style={s.tile}>
      <BadgeArt badge={item.badge} earned={item.habits.length > 0} style={s.tileImage} />
    </ActionPressable>)}
  </View>;
}

function BadgeDetail({ c, item, showRecipients }: { c: Palette; item: CollectedBadge; showRecipients: boolean }) {
  const { badge, habits } = item;
  const earned = habits.length > 0;
  return <View style={s.detail}>
    <BadgeArt badge={badge} earned={earned} style={s.hero} />
    <Text accessibilityRole="header" style={[styles.title, { color: c.ink, textAlign: 'center' }]}>{badgeLabel(badge)}</Text>
    {earned && <Text style={[styles.bodyText, { color: c.muted, textAlign: 'center' }]}>{t(ART[badge.id].meaning)}</Text>}
    <View style={[s.recipients, { borderTopColor: c.line }]}>
      <Text accessibilityRole="header" style={[styles.section, { color: c.ink }]}>{t('달성 조건')}</Text>
      <Text style={[styles.bodyText, { color: c.muted }]}>{badgeCondition(badge)}</Text>
    </View>
    {earned && showRecipients && <View style={[s.recipients, { borderTopColor: c.line }]}>
      <Text accessibilityRole="header" style={[styles.section, { color: c.ink }]}>{t('배지를 받은 습관')}</Text>
      <View style={styles.wrap}>
        {habits.map(habit => <Text key={habit} style={[s.habitName, { backgroundColor: c.soft, color: c.ink }]}>{habit}</Text>)}
      </View>
    </View>}
  </View>;
}

export function HabitBadgeButton({ c, onPress, allHabits = false }: { c: Palette; onPress: () => void; allHabits?: boolean }) {
  return <Button c={c} label={allHabits ? t('받은 배지') : t('배지')} icon="chevron-right" iconSize={14} style={s.smallButton} onPress={onPress} />;
}

export function HabitBadgeCollection({ c, sources, title, onClose, allHabits = false }: {
  c: Palette; sources: readonly BadgeSource[]; title: string; onClose: () => void; allHabits?: boolean;
}) {
  const [selectedId, setSelectedId] = useState<HabitBadgeId>();
  const { height } = useWindowDimensions();
  const byBadge = new Map<HabitBadge['id'], string[]>();
  for (const source of sources) {
    for (const badge of earnedHabitBadges(source.stats)) {
      const habits = byBadge.get(badge.id);
      if (habits) habits.push(source.title);
      else byBadge.set(badge.id, [source.title]);
    }
  }
  const badges = HABIT_BADGES.map(badge => ({ badge, habits: byBadge.get(badge.id) ?? [] }));
  const selection = badges.find(item => item.badge.id === selectedId);
  const back = () => setSelectedId(undefined);
  const label = allHabits ? t('받은 배지') : t('배지');

  return <DismissibleDialog c={c} onClose={onClose} onRequestClose={selection ? back : onClose}>
    <View style={styles.row}>
      {selection && <Button c={c} label="" icon="chevron-left" accessibilityLabel={t('배지 목록으로')} onPress={back} />}
      <View style={s.grow}>
        <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>{label}</Text>
        <Text style={[styles.caption, { color: c.muted }]}>{t('{0} · {1}/{2}종 획득', title, byBadge.size, badges.length)}</Text>
      </View>
      <Button c={c} label="" icon="close" accessibilityLabel={t('{0} 닫기', label)} onPress={onClose} />
    </View>
    <ScrollView key={selectedId ?? 'collection'} nestedScrollEnabled style={{ maxHeight: Math.round(height * 0.64) }}>
      {selection ? <BadgeDetail c={c} item={selection} showRecipients={allHabits} />
        : <BadgeGrid badges={badges} onSelect={item => setSelectedId(item.badge.id)} />}
    </ScrollView>
  </DismissibleDialog>;
}

export function HabitBadgeAwardDialog({ c, title, badges, reduceMotion, onClose }: {
  c: Palette; title: string; badges: readonly HabitBadge[]; reduceMotion: boolean; onClose: () => void;
}) {
  const single = badges.length === 1;
  return <DismissibleDialog c={c} onClose={onClose} overlay={reduceMotion ? undefined : <GoalConfetti />}>
    <Text accessibilityRole="header" accessibilityLiveRegion="polite"
      style={[styles.title, s.centerText, { color: c.ink }]}>{t('새 배지를 받았어요!')}</Text>
    <Text style={[styles.bodyText, s.centerText, { color: c.muted }]}>{title}</Text>
    <View style={s.awards}>
      {badges.map(badge => <View key={badge.id} style={s.award}>
        <BadgeArt badge={badge} style={single ? s.hero : s.awardImage} />
        <Text style={[styles.section, s.centerText, { color: c.ink }]}>{badgeLabel(badge)}</Text>
      </View>)}
    </View>
    <Button c={c} label={t('확인')} tone="primary" onPress={onClose} />
  </DismissibleDialog>;
}

export function HabitStreaks({ c, currentStreak, bestStreak }: { c: Palette; currentStreak: number; bestStreak: number }) {
  return <View style={styles.wrap}>
    <Text style={[styles.caption, { color: c.ink }]}>{t('연속 실천 {0}일', currentStreak)}</Text>
    <Text style={[styles.caption, { color: c.ink }]}>{t('최고 연속 실천 {0}일', bestStreak)}</Text>
  </View>;
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', width: '100%' },
  smallButton: { minHeight: CONTROL_HEIGHT.auxiliary, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5, alignSelf: 'flex-start' },
  tile: { width: '25%', aspectRatio: 1, minHeight: CONTROL_HEIGHT.auxiliary, padding: 3, borderRadius: 12 },
  tileImage: { width: '100%', height: '100%' },
  locked: { opacity: 0.7 },
  hero: { width: 138, height: 138 },
  centerText: { textAlign: 'center' },
  awards: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', columnGap: 10, rowGap: 4, marginBottom: 8 },
  award: { alignItems: 'center' },
  awardImage: { width: 75, height: 75 },
  detail: { alignItems: 'center', gap: 6, paddingBottom: 5 },
  grow: { flex: 1, minWidth: 0, gap: 3 },
  recipients: { alignSelf: 'stretch', borderTopWidth: 1, marginTop: 4, paddingTop: 10, gap: 6 },
  habitName: { paddingVertical: 5, paddingHorizontal: 9, borderRadius: 9, fontSize: 12, fontWeight: '700' },
});
