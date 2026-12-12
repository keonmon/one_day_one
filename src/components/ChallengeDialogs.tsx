import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { challengeStats, dayNumber, upcomingChallengeGoal, type Challenge, type ChallengePlan, type DayRecord } from '../domain/challenge';
import { GoalConfetti } from './RecordConfetti';
import { Button, Panel, styles, WarmPanel, type Palette } from './ui';

const EMPTY_RECORDS: DayRecord[] = [];

export function ChallengeDialogs({ c, today, items, records, goal, goalBusy, goalError, record, recordBusy,
  recordOutcome, pledgePlan, reduceMotion, closeGoal, closeRecord, closePledge, openTodayRecord, applyGoal, storeRecord }: {
  c: Palette; today: string; items: Challenge[]; records: Record<number, DayRecord[]>;
  goal?: Challenge; goalBusy: boolean; goalError: string;
  record: { id: number; date: string } | null; recordBusy: boolean; recordOutcome: DayRecord['outcome'] | null | undefined;
  pledgePlan?: ChallengePlan; reduceMotion: boolean;
  closeGoal: () => void; closeRecord: () => void; closePledge: () => void;
  openTodayRecord: (id: number) => void;
  applyGoal: (challenge: Challenge, action: 'finish' | 'advance') => Promise<void>;
  storeRecord: (outcome: DayRecord['outcome'] | null) => Promise<void>;
}) {
  if (!goal && !record && !pledgePlan) return null;
  const nextGoal = goal && upcomingChallengeGoal(goal, today);
  const goalStats = goal && challengeStats(goal, records[goal.id] ?? EMPTY_RECORDS, today);
  const todayGoalOutcome = goalStats?.goalDate === today && goal
    ? records[goal.id]?.find(day => day.date === today)?.outcome : undefined;
  const goalDayUnrecorded = goal?.status === 'active' && dayNumber(goal.startDate, today) === goal.targetDays &&
    !records[goal.id]?.some(day => day.date === today);

  function close() {
    if (goal) { if (!goalBusy) closeGoal(); return; }
    if (!recordBusy) { closeRecord(); closePledge(); }
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View style={[s.scrim, { backgroundColor: c.overlay }]}>
        {!goal && <Pressable accessibilityLabel={record ? '기록 창 닫기' : '다짐 창 닫기'} onPress={close}
          style={StyleSheet.absoluteFill} />}
        {goal && goalStats && goal.status === 'active' && !goalDayUnrecorded && !reduceMotion &&
          <GoalConfetti key={`${goal.id}:${goal.targetDays}`} />}
        {goal && goalStats ? <Panel c={c} style={s.record}>
          <Text accessibilityRole="header" style={[styles.section, { color: c.ink }]}>
            {goal.targetDays}일 목표 {goal.status === 'completed' ? '완료' : '도달'}
          </Text>
          <Text style={[styles.title, { color: c.ink }]} accessibilityLiveRegion="polite">
            {goal.targetDays}일 동안 {goalStats.successful}일을 해냈어요.
          </Text>
          {todayGoalOutcome && <Text style={[styles.bodyText, { color: c.muted }]}>
            {todayGoalOutcome === 'success' ? '오늘도 해냈어요.' : '오늘을 기록했어요. 내일도 여기서 이어갈 수 있어요.'}
          </Text>}
          {nextGoal && <>
            <Text style={[styles.caption, { color: c.muted }]}>
              첫 시작일부터 누적 {nextGoal.targetDays}일 · 목표일 {nextGoal.goalDate}
              {nextGoal.remainingDays > 0 ? ` · 남은 기간 ${nextGoal.remainingDays}일` : ' · 목표일 지남'}
            </Text>
            <Button c={c} label={`${nextGoal.targetDays}일 목표로 이어가기`} icon="chevron-right" tone="primary"
              disabled={goalBusy} onPress={() => void applyGoal(goal, 'advance')} />
          </>}
          {goalDayUnrecorded && <>
            <Text style={[styles.caption, { color: c.muted }]}>마지막 날의 기록이 비어 있어요. 오늘이 지나면 미기록으로 집계돼요.</Text>
            <Button c={c} label="오늘 기록하기" icon="edit" disabled={goalBusy}
              onPress={() => { closeGoal(); openTodayRecord(goal.id); }} />
          </>}
          {goal.status !== 'completed' && <Button c={c} label={goalDayUnrecorded ? '기록 없이 마무리' : '여기까지 마무리'} icon="check"
            disabled={goalBusy} onPress={() => void applyGoal(goal, 'finish')} />}
          {!!goalError && <Text accessibilityLiveRegion="polite" style={{ color: c.danger }}>{goalError}</Text>}
          <Button c={c} label="닫기" disabled={goalBusy} onPress={() => closeGoal()} />
        </Panel> : record ? <Panel c={c} style={s.record}>
          <Text accessibilityRole="header" style={[styles.section, { color: c.ink }]}>
            {recordOutcome ? '기록 수정' : record.date === today ? '오늘의 기록' : '하루 기록'}
          </Text>
          <Text style={[styles.caption, { color: c.muted }]}>{items.find(item => item.id === record.id)?.title}</Text>
          {record.date !== today && <Text style={[styles.caption, { color: c.muted }]}>{record.date}</Text>}
          <Text style={[styles.bodyText, { color: c.ink }]}>어떤 하루였나요?</Text>
          <View style={styles.row}>
            <Button c={c} label="해냈어요" icon="check" pressed={recordOutcome === 'success'}
              tone={recordOutcome === 'success' ? 'primary' : 'outline'} style={s.recordOption} disabled={recordBusy} onPress={() => storeRecord('success')} />
            <Button c={c} label="어려웠어요" icon="minus-circle" pressed={recordOutcome === 'failure'}
              tone={recordOutcome === 'failure' ? 'primary' : 'outline'} style={s.recordOption} disabled={recordBusy} onPress={() => storeRecord('failure')} />
          </View>
          {recordOutcome ? <Button c={c} label="선택 취소" disabled={recordBusy} onPress={() => storeRecord(null)} />
            : <Button c={c} label="나중에 기록" disabled={recordBusy} onPress={() => closeRecord()} />}
        </Panel> : pledgePlan && <WarmPanel c={c} style={s.record}>
          <Text accessibilityRole="header" style={[styles.section, { color: c.ink }]}>내 다짐</Text>
          {!!pledgePlan.reason && <Text style={[styles.caption, { color: c.muted }]}>{pledgePlan.reason}</Text>}
          <Text style={[styles.bodyText, { color: c.ink }]}>{pledgePlan.response}</Text>
          <Button c={c} label="닫기" tone="primary" onPress={() => closePledge()} />
        </WarmPanel>}
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'center', padding: 16 },
  record: { alignSelf: 'center', width: '100%', maxWidth: 420, padding: 20 },
  recordOption: { flex: 1, minWidth: 0 },
});
