import React, { memo, useRef, useState } from 'react';
import { Animated, Platform, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import {
  addDays, canEditChallengeDate, canEditDate, canRecordChallengeToday, challengeStats, dayNumber, NO_RECORDS_LABEL, successRateBasis,
  type Challenge, type DayRecord,
} from '../domain/challenge';
import { Icon, type IconName } from './Icon';
import { RecordCompletion } from './RecordFeedback';
import { ActionPressable, Button, ChallengeStar, styles, WarmPanel, type Palette } from './ui';

const GRID_TOP = 4;
const ROW_HEIGHT = 54;
const CELL_HEIGHT = 46;
const DAY_APPEARANCE = {
  success: { label: '해낸 날', icon: 'check', cellColor: 'onSuccess', background: 'success', legendColor: 'success' },
  failure: { label: '어려웠던 날', icon: 'minus-circle', cellColor: 'danger', background: 'dangerSoft', legendColor: 'danger' },
  unrecorded: { label: '미기록', icon: 'circle', cellColor: 'muted', background: 'surface', legendColor: 'muted' },
  future: { label: '예정', icon: 'clock', cellColor: 'muted', background: 'surface', legendColor: 'muted' },
} satisfies Record<string, { label: string; icon: IconName; cellColor: keyof Palette; background: keyof Palette; legendColor: keyof Palette }>;

export const ChallengeCalendar = memo(function ChallengeCalendar({
  c, challenge, records, today, primary, onPrimary, onDetails, onRecord, onGoal, onTodayRecord, onPlan, feedbackKey, reduceMotion, compact,
}: {
  c: Palette; challenge: Challenge; records: DayRecord[]; today: string; primary: boolean;
  onPrimary: (id: number) => void; onDetails: (id: number) => void; onRecord: (id: number, date: string) => void;
  onGoal: (id: number) => void; onTodayRecord: (id: number) => void;
  onPlan: (id: number) => void;
  feedbackKey?: number; reduceMotion: boolean; compact: boolean;
}) {
  const scroller = useRef<ScrollViewInstance>(null);
  const initial = useRef('');
  const scrollOffset = useRef(0);
  const [height, setHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const [jumpDirection, setJumpDirection] = useState<'up' | 'down' | null>(null);
  const jumpProgress = useRef(new Animated.Value(0)).current;
  const showJump = jumpDirection !== null;
  const separateActions = compact && Boolean(challenge.plan);
  const stats = React.useMemo(() => challengeStats(challenge, records, today), [challenge, records, today]);
  const unrecordedDays = stats.denominator - stats.recorded;
  const outcomes = React.useMemo(() => new Map(records.map(record => [record.date, record.outcome])), [records]);
  const completed = challenge.status === 'completed';
  const completedCanEdit = completed && canEditChallengeDate(challenge, stats.goalDate < today ? stats.goalDate : today, today);
  const todayNumber = dayNumber(challenge.startDate, today);
  const todayOutcome = outcomes.get(today);
  const canRecordToday = canRecordChallengeToday(challenge, today);
  const reachedGoal = stats.elapsed === challenge.targetDays;
  const pastGoal = !completed && todayNumber > challenge.targetDays;
  const hasToday = todayNumber >= 1 && todayNumber <= challenge.targetDays;
  const hasJumpTarget = hasToday || reachedGoal;
  const goalRow = Math.floor(Math.max(0, (hasToday ? todayNumber : stats.elapsed) - 1) / 5);
  const cellTop = GRID_TOP + goalRow * ROW_HEIGHT + (ROW_HEIGHT - CELL_HEIGHT) / 2;
  const cellBottom = cellTop + CELL_HEIGHT;
  const progressOffset = Math.max(0, Math.min(contentHeight - height, (cellTop + cellBottom - height) / 2));
  const updateGoalJump = React.useCallback((offset: number) => {
    if (!hasJumpTarget || height <= 0) setJumpDirection(null);
    else if (cellBottom <= offset) setJumpDirection('up');
    else if (cellTop >= offset + height) setJumpDirection('down');
    else setJumpDirection(null);
  }, [hasJumpTarget, height, cellTop, cellBottom]);
  React.useLayoutEffect(() => {
    const key = `${today}:${challenge.targetDays}`;
    if (height > 0 && contentHeight >= Math.ceil(challenge.targetDays / 5) * ROW_HEIGHT && initial.current !== key) {
      initial.current = key;
      scrollOffset.current = progressOffset;
      scroller.current?.scrollTo({ y: progressOffset, animated: false });
    }
    updateGoalJump(scrollOffset.current);
  }, [height, contentHeight, today, challenge.targetDays, progressOffset, updateGoalJump]);
  React.useLayoutEffect(() => {
    if (!showJump || reduceMotion) {
      jumpProgress.setValue(showJump ? 1 : 0);
      return;
    }
    const animation = Animated.spring(jumpProgress, {
      toValue: 1, speed: 20, bounciness: 8, useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [jumpProgress, reduceMotion, showJump]);

  return (
    <View style={s.page}>
      <WarmPanel c={c} style={s.summary}>
        <View style={[s.summaryHeader, separateActions && s.stackedHeader]}>
          <View style={s.heading}>
            <ChallengeStar c={c} primary={!completed && primary}
              onSelect={completed ? undefined : () => onPrimary(challenge.id)} />
            <Text numberOfLines={2} accessibilityRole="header" style={[styles.section, s.title, { color: c.ink }]}>{challenge.title}</Text>
          </View>
          <View style={[s.summaryActions, separateActions && s.stackedActions]}>
            {challenge.plan && <Button c={c} label="내 다짐" icon="bookmark" iconSize={15} tone="outline"
              style={s.summaryButton} onPress={() => onPlan(challenge.id)} />}
            <Button c={c} label="상세" icon="chevron-right" iconSize={15} tone="outline"
              style={s.summaryButton} onPress={() => onDetails(challenge.id)} />
          </View>
        </View>
        {canRecordToday && (
          <View style={[styles.row, s.today, { borderColor: c.line }]}>
            <View style={s.title}>
              <Text style={[styles.section, { color: c.ink }]}>오늘은 {todayNumber}일 차</Text>
              <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: c.muted }]}>
                {todayOutcome ? DAY_APPEARANCE[todayOutcome].label : '아직 기록 전'}
              </Text>
            </View>
            {todayOutcome ? <RecordCompletion c={c} outcome={todayOutcome} feedbackKey={feedbackKey}
              reduceMotion={reduceMotion} onEdit={() => onTodayRecord(challenge.id)} /> :
              <Button c={c} icon="plus" tone="primary" label="오늘 기록하기" style={s.recordButton}
                onPress={() => onTodayRecord(challenge.id)} />}
          </View>
        )}
        <View style={s.stats}>
          <Text style={[styles.caption, { color: c.muted }]}>
            {stats.elapsed}/{challenge.targetDays}일{stats.denominator ? ` · 성공률 ${stats.rate}% · 연속 ${stats.streak}일` : ` · ${NO_RECORDS_LABEL}`}
          </Text>
          {stats.denominator > 0 && (
            <Text style={[styles.caption, { color: c.muted }]}>
              {successRateBasis(stats)}{unrecordedDays > 0 ? ` · 미기록 ${unrecordedDays}일 포함` : ''} · 최고 연속 {stats.bestStreak}일
            </Text>
          )}
        </View>
        {reachedGoal && (
          <View style={styles.wrap}>
            <Button c={c} icon={completed ? 'check' : 'flag'} tone="outline"
              label={pastGoal ? challenge.targetDays < 90 ? '다음 목표 이어가기' : '90일 마무리'
                : `${challenge.targetDays}일 목표 ${completed ? '완료' : '도달'}`}
              onPress={() => onGoal(challenge.id)} />
            {completed && <Text style={[styles.caption, { color: c.ink }]}>완료일 {stats.goalDate}</Text>}
          </View>
        )}
        {completedCanEdit && <Text style={[styles.caption, { color: c.muted }]}>오늘 포함 최근 5일 중 챌린지 기간에 해당하는 기록을 수정할 수 있어요.</Text>}
      </WarmPanel>
      <View style={s.days}>
        <ScrollView
          ref={scroller} nestedScrollEnabled removeClippedSubviews={false}
          accessibilityLabel="챌린지 캘린더"
          style={s.days} contentContainerStyle={s.grid}
          onLayout={event => setHeight(event.nativeEvent.layout.height)}
          onContentSizeChange={(_, size) => setContentHeight(size)}
          scrollEventThrottle={32}
          onScroll={event => {
            scrollOffset.current = event.nativeEvent.contentOffset.y;
            updateGoalJump(scrollOffset.current);
          }}
        >
          {Array.from({ length: challenge.targetDays }, (_, index) => {
            const date = addDays(challenge.startDate, index);
            const outcome = outcomes.get(date);
            const editable = canEditDate(date, today);
            const isToday = date === today;
            const appearance = DAY_APPEARANCE[outcome ?? (date > today ? 'future' : 'unrecorded')];
            const color = isToday && !outcome ? c.accent : c[appearance.cellColor];
            const shortDate = date.slice(5).split('-').map(Number).join('/');
            const dayLabel = `${isToday ? '오늘, ' : ''}${index + 1}일 차, ${date}, ${isToday && !outcome ? '아직 기록 전' : appearance.label}`;
            const cell = (
              <View style={[s.cell, { backgroundColor: c[appearance.background],
                borderColor: editable ? c.accent : c.line, borderWidth: isToday ? 2 : editable ? 1.5 : 1 }]}>
                <View style={s.cellContent}>
                  <Text style={[s.number, { color }]}>{index + 1}</Text>
                  <Icon name={appearance.icon} color={color} size={13} />
                </View>
                <Text numberOfLines={1} style={[s.dateLabel, { color }, isToday && s.todayLabel]}>
                  {isToday ? `오늘 ${shortDate}` : shortDate}
                </Text>
                {editable && <View style={[s.editBadge, { backgroundColor: c.accent, borderColor: c.bg }]}>
                  <Icon name="edit" color={c.onAccent} size={10} />
                </View>}
              </View>
            );
            return editable ? (
              <ActionPressable key={date} accessibilityRole="button" accessibilityLabel={`${dayLabel}, ${outcome ? '수정 가능' : '기록 가능'}`}
                onPress={() => onRecord(challenge.id, date)} style={s.day}>{cell}</ActionPressable>
            ) : <View key={date} accessible accessibilityLabel={dayLabel} style={s.day}>{cell}</View>;
          })}
        </ScrollView>
        {showJump && <Animated.View pointerEvents="box-none" style={[s.jumpOverlay, {
          opacity: jumpProgress.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
          transform: [{ translateY: jumpProgress.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
        }]}>
          <Button c={c} label="" icon={jumpDirection === 'up' ? 'chevron-up' : 'chevron-down'}
            accessibilityLabel={hasToday ? '오늘 날짜로 스크롤' : '목표 날짜로 스크롤'}
            tone="primary" style={s.jumpButton} onPress={() => scroller.current?.scrollTo({ y: progressOffset, animated: !reduceMotion })} />
        </Animated.View>}
      </View>
      <View style={s.legend}>
        {Object.values(DAY_APPEARANCE).map(({ label, icon, legendColor }) => (
          <View key={label} style={s.legendItem}>
            <Icon name={icon} color={c[legendColor]} size={14} />
            <Text style={[styles.caption, { color: c.ink }]}>{label}</Text>
          </View>
        ))}
        <View style={s.legendItem}>
          <Icon name="edit" color={c.accent} size={14} />
          <Text style={[styles.caption, { color: c.ink }]}>기록·수정 가능</Text>
        </View>
      </View>
    </View>
  );
});

const s = StyleSheet.create({
  page: { flex: 1, minHeight: 0, paddingHorizontal: 16, gap: 4 },
  summary: { gap: 8, padding: 12 },
  summaryHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stackedHeader: { flexDirection: 'column', alignItems: 'stretch' },
  heading: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 3 },
  summaryActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stackedActions: { alignSelf: 'flex-end' },
  title: { flex: 1, minWidth: 0 },
  summaryButton: { paddingHorizontal: 7, gap: 5 },
  today: { borderTopWidth: 1, paddingTop: 8 },
  recordButton: { maxWidth: '62%', paddingHorizontal: 9 },
  stats: { gap: 2 },
  days: { flex: 1, minHeight: 0 },
  jumpOverlay: { position: 'absolute', left: 0, right: 0, bottom: 8, zIndex: 2, alignItems: 'center' },
  jumpButton: { borderRadius: 24, boxShadow: '0 3px 10px rgba(60, 41, 39, 0.24)', elevation: 3 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingTop: GRID_TOP, paddingBottom: 6 },
  day: { width: '20%', height: ROW_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  cell: { width: '86%', maxWidth: 70, height: CELL_HEIGHT, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  editBadge: { position: 'absolute', top: -4, right: -3, width: 16, height: 16, borderRadius: 8, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center' },
  cellContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2 },
  number: { fontSize: 16, fontVariant: ['tabular-nums'], fontWeight: '800' },
  dateLabel: { fontSize: 10, fontVariant: ['tabular-nums'] },
  todayLabel: { fontWeight: '700' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 10, rowGap: 3, paddingBottom: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },
});
