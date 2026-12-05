import React, { memo, useRef, useState } from 'react';
import { Animated, Platform, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { addDays, canEditDate, canRecordChallengeToday, challengeStats, dayNumber, type Challenge, type DayRecord } from '../domain/challenge';
import { ActionPressable, Button, styles, WarmPanel, type Palette } from './ui';

const GRID_TOP = 8;
const ROW_HEIGHT = 52;
const CELL_HEIGHT = 43;

export const ChallengeCalendar = memo(function ChallengeCalendar({
  c, challenge, records, today, primary, onPrimary, onDetails, onRecord, onGoal, onTodayRecord, onPlan,
}: {
  c: Palette; challenge: Challenge; records: DayRecord[]; today: string; primary: boolean;
  onPrimary: (id: number) => void; onDetails: (id: number) => void; onRecord: (id: number, date: string) => void;
  onGoal: (id: number) => void;
  onTodayRecord: (id: number) => void;
  onPlan: (id: number) => void;
}) {
  const scroller = useRef<ScrollViewInstance>(null);
  const initial = useRef('');
  const [height, setHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const [showGoalJump, setShowGoalJump] = useState(false);
  const [actionHeight, setActionHeight] = useState(0);
  const goalEntrance = useRef(new Animated.Value(0)).current;
  const scrollOffset = useRef(0);
  const stats = React.useMemo(() => challengeStats(challenge, records, today), [challenge, records, today]);
  const outcomes = React.useMemo(() => new Map(records.map(record => [record.date, record.outcome])), [records]);
  const completed = challenge.status === 'completed';
  const todayNumber = dayNumber(challenge.startDate, today);
  const needsTodayRecord = canRecordChallengeToday(challenge, today) && !outcomes.has(today);
  const needsGoalDecision = challenge.status === 'active' && todayNumber > challenge.targetDays;
  const goalRow = Math.floor(Math.max(0, stats.elapsed - 1) / 5);
  const cellTop = GRID_TOP + goalRow * ROW_HEIGHT + (ROW_HEIGHT - CELL_HEIGHT) / 2;
  const cellBottom = cellTop + CELL_HEIGHT;
  const progressOffset = Math.max(0, Math.min(contentHeight - height, (cellTop + cellBottom - height) / 2));
  const updateGoalJump = React.useCallback((offset: number) => {
    setShowGoalJump(height > 0 && (cellBottom <= offset || cellTop >= offset + height));
  }, [height, cellTop, cellBottom]);
  React.useLayoutEffect(() => {
    const key = `${today}:${challenge.targetDays}`;
    if (height > 0 && contentHeight >= Math.ceil(challenge.targetDays / 5) * ROW_HEIGHT && initial.current !== key) {
      initial.current = key;
      scrollOffset.current = progressOffset;
      scroller.current?.scrollTo({ y: progressOffset, animated: false });
    }
    updateGoalJump(scrollOffset.current);
  }, [height, contentHeight, today, challenge.targetDays, progressOffset, updateGoalJump]);
  React.useEffect(() => {
    goalEntrance.setValue(0);
    if (!showGoalJump) return;
    const animation = Animated.spring(goalEntrance, {
      toValue: 1, speed: 20, bounciness: 9, useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [showGoalJump, goalEntrance]);

  return (
    <View style={s.page}>
      <WarmPanel c={c}>
        <View style={styles.row}>
          <Text numberOfLines={2} style={[styles.section, s.title, { color: c.ink }]}>{challenge.title}</Text>
          {primary ? (
            <View accessible accessibilityLabel="현재 대표 챌린지" style={[s.primaryMark, { backgroundColor: c.surface, borderColor: c.accent }]}>
              <Text style={[styles.icon, { color: c.accent }]}>★</Text>
            </View>
          ) : <Button c={c} label="" icon="☆" accessibilityLabel="대표 챌린지로 설정"
            style={{ backgroundColor: c.surface, borderWidth: 1, borderColor: c.accent }} onPress={() => onPrimary(challenge.id)} />}
          <Button c={c} tone="primary" label="상세" icon="›" onPress={() => onDetails(challenge.id)} />
        </View>
        <Text style={[styles.caption, { color: c.muted }]}>
          {stats.elapsed}/{challenge.targetDays}일 · 성공률 {stats.rate}% · 연속 {stats.streak}일
        </Text>
        <View style={styles.wrap}>
          <View style={[s.milestone, { backgroundColor: c.surface }]}>
            <Text style={[styles.caption, { color: c.accent, fontWeight: '700' }]}>✦ 최고 연속 성공 {stats.bestStreak}일</Text>
          </View>
        </View>
        {stats.elapsed === challenge.targetDays && !needsGoalDecision && (
          <View style={completed ? styles.wrap : undefined}>
            <Button c={c} icon={completed ? '✓' : '⚑'}
              label={`${challenge.targetDays}일 목표 ${completed ? '완료' : '도달'}`}
              onPress={() => onGoal(challenge.id)} />
            {completed && (
              <Text style={[styles.caption, { color: c.ink, fontWeight: '700' }]}>완료일 {stats.goalDate}</Text>
            )}
          </View>
        )}
      </WarmPanel>
      <View style={s.days}>
      <ScrollView
        ref={scroller} nestedScrollEnabled removeClippedSubviews={false}
        style={s.days} contentContainerStyle={[s.grid, { paddingBottom: 10 + actionHeight }]}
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
          const future = date > today;
          const color = outcome === 'success' ? c.onSuccess : outcome === 'failure' ? c.danger : editable ? c.accent : c.muted;
          const backgroundColor = outcome === 'success' ? c.success : outcome === 'failure' ? c.dangerSoft : editable ? c.soft : c.surface;
          const label = outcome === 'success' ? '해낸 날' : outcome === 'failure' ? '어려웠던 날' : future ? '예정' : '미기록';
          const dayLabel = `${index + 1}일 차, ${label}`;
          const circle = (
              <View style={[s.cell, { backgroundColor, borderColor: isToday ? c.accent : editable ? c.accent : c.line, borderWidth: isToday ? 2 : 1, opacity: future ? 0.6 : 1 }]}>
                <Text style={[s.number, { color }]}>{index + 1}</Text>
              </View>
          );
          return editable ? (
            <ActionPressable key={date} accessibilityRole="button" accessibilityLabel={`${dayLabel}, 수정 가능`}
              onPress={() => onRecord(challenge.id, date)} style={s.day}>{circle}</ActionPressable>
          ) : <View key={date} accessible accessibilityLabel={dayLabel} style={s.day}>{circle}</View>;
        })}
      </ScrollView>
        <View pointerEvents="box-none" style={s.actions} onLayout={event => setActionHeight(event.nativeEvent.layout.height)}>
          {challenge.plan && <Button c={c} label="내 다짐" icon="✦"
            style={[s.floatButton, s.planButton, { backgroundColor: c.surface, borderColor: c.accent }]}
            onPress={() => onPlan(challenge.id)} />}
          {showGoalJump && (
            <Animated.View style={{
              opacity: goalEntrance.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
              transform: [
                { translateY: goalEntrance.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) },
                { scale: goalEntrance.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1] }) },
              ],
            }}>
              <Button c={c} label="현재 목표로" icon="◎"
                style={[s.floatButton, { backgroundColor: c.surface, borderColor: c.accent }]}
                onPress={() => scroller.current?.scrollTo({ y: progressOffset, animated: true })} />
            </Animated.View>
          )}
          {needsTodayRecord && <Button c={c} label="오늘 기록하기" icon="+" tone="primary"
            style={[s.floatButton, { borderColor: c.accent }]} onPress={() => onTodayRecord(challenge.id)} />}
          {needsGoalDecision && <Button c={c} label={challenge.targetDays < 90 ? '다음 목표 이어가기' : '90일 마무리'} icon="⚑" tone="primary"
            style={[s.floatButton, { borderColor: c.accent }]} onPress={() => onGoal(challenge.id)} />}
        </View>
      </View>
      <Text style={[styles.caption, s.legend, { color: c.muted }]}>
        <Text style={{ color: c.success }}>● 해낸 날</Text>  <Text style={{ color: c.danger }}>● 어려웠던 날</Text>  ◌ 미기록·예정
      </Text>
    </View>
  );
});

const s = StyleSheet.create({
  page: { flex: 1, minHeight: 0, paddingHorizontal: 16, gap: 8 },
  title: { flex: 1, minWidth: 0 },
  primaryMark: { width: 44, height: 44, borderWidth: 1, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  milestone: { alignSelf: 'flex-start', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3 },
  days: { flex: 1, minHeight: 0 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingTop: GRID_TOP, paddingBottom: 10 },
  day: { width: '20%', height: ROW_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  cell: { width: '78%', maxWidth: 62, minHeight: CELL_HEIGHT, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  actions: { position: 'absolute', bottom: 6, right: 4, left: 4, flexDirection: 'row', flexWrap: 'wrap',
    gap: 7, justifyContent: 'flex-end', alignItems: 'flex-end' },
  floatButton: { borderWidth: 1, borderRadius: 22, boxShadow: '0px 3px 9px rgba(30,17,19,0.18)', elevation: 3 },
  planButton: { marginRight: 'auto' },
  number: { fontSize: 18, fontVariant: ['tabular-nums'], fontWeight: '800' },
  legend: { textAlign: 'center', paddingBottom: 4 },
});
