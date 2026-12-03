import React, { memo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { addDays, canEditDate, challengeStats, type Challenge, type DayRecord } from '../domain/challenge';
import { Button, Panel, styles, type Palette } from './ui';

export const ChallengeCalendar = memo(function ChallengeCalendar({
  c, challenge, records, today, primary, onPrimary, onDashboard, onRecord,
}: {
  c: Palette; challenge: Challenge; records: DayRecord[]; today: string; primary: boolean;
  onPrimary: (id: number) => void; onDashboard: (id: number) => void; onRecord: (id: number, date: string) => void;
}) {
  const scroller = useRef<ScrollViewInstance>(null);
  const initial = useRef('');
  const [height, setHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const stats = challengeStats(challenge, records, today);
  const todayRow = Math.floor(Math.max(0, stats.elapsed - 1) / 5);
  const dayHeight = 52;
  const jumpToProgress = () => {
    const y = Math.max(0, Math.min(contentHeight - height, 8 + todayRow * dayHeight - (height - dayHeight) / 2));
    scroller.current?.scrollTo({ y, animated: false });
  };
  React.useLayoutEffect(() => {
    const key = `${today}:${challenge.targetDays}`;
    if (height > 0 && contentHeight >= Math.ceil(challenge.targetDays / 5) * dayHeight && initial.current !== key) {
      initial.current = key;
      jumpToProgress();
    }
  }, [height, contentHeight, today, challenge.targetDays, todayRow]);

  const outcomes = React.useMemo(() => new Map(records.map(record => [record.date, record.outcome])), [records]);

  return (
    <View style={s.page}>
      <Panel c={c}>
        <View style={styles.row}>
          <Text numberOfLines={2} style={[styles.section, s.title, { color: c.ink }]}>{challenge.title}</Text>
          <Button c={c} label={primary ? '★' : '☆'} accessibilityLabel={primary ? '현재 대표 챌린지' : '대표 챌린지로 설정'} disabled={primary} onPress={() => onPrimary(challenge.id)} />
          <Button c={c} label="대시보드 ›" onPress={() => onDashboard(challenge.id)} />
        </View>
        <Text style={[styles.caption, { color: c.muted }]}>
          {stats.elapsed}/{challenge.targetDays}일 · 연속 {stats.streak}일 · 성공률 {stats.rate}%
        </Text>
      </Panel>
      <View style={s.meta}>
        <Text style={[styles.caption, { color: c.muted }]}>하루 기록</Text>
        <Pressable accessibilityRole="button" onPress={jumpToProgress} hitSlop={8}>
          <Text style={[styles.caption, { color: c.accent, fontWeight: '700' }]}>진행일로 이동 ↓</Text>
        </Pressable>
      </View>
      <ScrollView
        ref={scroller} nestedScrollEnabled removeClippedSubviews={false}
        style={s.days} contentContainerStyle={s.grid}
        onLayout={event => setHeight(event.nativeEvent.layout.height)}
        onContentSizeChange={(_, size) => setContentHeight(size)}
      >
        {Array.from({ length: challenge.targetDays }, (_, index) => {
          const date = addDays(challenge.startDate, index);
          const outcome = outcomes.get(date);
          const editable = canEditDate(date, today);
          const isToday = date === today;
          const future = date > today;
          const color = outcome === 'success' ? c.onAccent : outcome === 'failure' ? c.danger : editable ? c.accent : c.muted;
          const backgroundColor = outcome === 'success' ? c.accent : outcome === 'failure' ? c.dangerSoft : editable ? c.soft : c.surface;
          const label = outcome === 'success' ? '성공' : outcome === 'failure' ? '실패' : future ? '예정' : '미기록';
          return (
            <Pressable key={date} accessibilityRole="button" accessibilityLabel={`${index + 1}일 차, ${label}${editable ? ', 수정 가능' : ''}`}
              disabled={!editable} onPress={() => onRecord(challenge.id, date)} style={[s.day, { height: dayHeight }]}>
              <View style={[s.cell, { backgroundColor, borderColor: isToday ? c.accent : editable ? c.accent : c.line, borderWidth: isToday ? 2 : 1, opacity: future ? 0.6 : 1 }]}>
                <Text style={[s.number, { color }]}>{index + 1}</Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
      <Text style={[styles.caption, s.legend, { color: c.muted }]}>
        <Text style={{ color: c.accent }}>● 성공</Text>  <Text style={{ color: c.danger }}>● 실패</Text>  ◌ 미기록·예정  ·  오늘 포함 최근 6일 수정
      </Text>
    </View>
  );
});

const s = StyleSheet.create({
  page: { flex: 1, minHeight: 0, paddingHorizontal: 16, gap: 8 },
  title: { flex: 1, minWidth: 0 },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 3, minHeight: 28 },
  days: { flex: 1, minHeight: 0 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingTop: 8, paddingBottom: 10 },
  day: { width: '20%', alignItems: 'center', justifyContent: 'center' },
  cell: { width: '78%', maxWidth: 62, minHeight: 43, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  number: { fontSize: 18, fontVariant: ['tabular-nums'], fontWeight: '800' },
  legend: { textAlign: 'center', paddingBottom: 4 },
});
