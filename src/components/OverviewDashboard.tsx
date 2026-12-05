import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { evaluationFor, type Evaluation } from '../content/evaluations';
import { listEvaluations } from '../data/database';
import { dashboardChallengeStats, type Challenge, type DashboardPeriod, type DayRecord } from '../domain/challenge';
import { ActionPressable, Button, Panel, styles, WarmPanel, type Palette } from './ui';

export type DashboardStatus = 'all' | Challenge['status'];

export function OverviewDashboard({ c, items, records, primaryId, today, period, onPeriod, status, onStatus,
  onDetails, onChallenge, onCreate }: {
  c: Palette; items: Challenge[]; records: Record<number, DayRecord[]>; primaryId: number | null;
  today: string; onDetails: (id: number) => void; onChallenge: (id: number) => void; onCreate: () => void;
  period: DashboardPeriod; onPeriod: (period: DashboardPeriod) => void;
  status: DashboardStatus; onStatus: (status: DashboardStatus) => void;
}) {
  const [evaluations, setEvaluations] = useState<Evaluation[]>([]);
  const [evaluationError, setEvaluationError] = useState(false);
  const [showMore, setShowMore] = useState(false);
  useEffect(() => {
    let active = true;
    listEvaluations()
      .then(rows => { if (active) setEvaluations(rows); })
      .catch(() => { if (active) setEvaluationError(true); });
    return () => { active = false; };
  }, []);

  const historyRows = useMemo(() =>
    items.map(challenge => ({
      challenge,
      history: dashboardChallengeStats(challenge, records[challenge.id] ?? [], today, 'all'),
    })),
  [items, records, today]);
  const rows = useMemo(() => historyRows.map(row => ({
    ...row,
    stats: period === 'all' ? row.history : dashboardChallengeStats(row.challenge, records[row.challenge.id] ?? [], today, period),
  })), [historyRows, period, records, today]);
  const visibleRows = rows.filter(({ challenge }) => status === 'all' || challenge.status === status);
  const total = rows.reduce((sum, { stats, history }) => ({
    successes: sum.successes + stats.successful,
    days: sum.days + stats.denominator,
    recorded: sum.recorded + stats.recorded,
    lifetimeRecorded: sum.lifetimeRecorded + history.recorded,
    best: Math.max(sum.best, history.bestStreak),
    sumBest: sum.sumBest + history.bestStreak,
    withHistory: sum.withHistory + Number(history.denominator > 0),
    rates: sum.rates + (stats.denominator ? (100 * stats.successful) / stats.denominator : 0),
    withData: sum.withData + Number(stats.denominator > 0),
  }), { successes: 0, days: 0, recorded: 0, lifetimeRecorded: 0, best: 0, sumBest: 0, withHistory: 0, rates: 0, withData: 0 });
  const rate = total.days ? Math.round((100 * total.successes) / total.days) : null;
  const evaluation = evaluationFor(evaluations, total.recorded, total.days, total.successes);

  return (
    <ScrollView style={s.scroll} contentContainerStyle={styles.body} stickyHeaderIndices={rows.length > 0 ? [1] : undefined}>
      <Text accessibilityRole="header" style={[styles.title, { color: c.ink }]}>한눈에 보기</Text>
      {rows.length > 0 && (
        <View accessibilityLabel="한눈에 보기 집계 기간" style={[s.periodBar, { backgroundColor: c.bg, borderBottomColor: c.line }]}>
          <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false} style={s.periodScroller}
            contentContainerStyle={s.periodChips}>
            {([7, 30, 'all'] as const).map(value => (
              <ActionPressable key={value} accessibilityRole="button" aria-selected={period === value}
                accessibilityLabel={value === 'all' ? '전체' : `최근 ${value}일`} onPress={() => onPeriod(value)}
                style={[s.periodChip, { backgroundColor: period === value ? c.accent : c.surface,
                  borderColor: period === value ? c.accent : c.line }]}>
                <Text style={[styles.buttonText, { color: period === value ? c.onAccent : c.ink }]}>
                  {value === 'all' ? '전체' : `최근 ${value}일`}
                </Text>
              </ActionPressable>
            ))}
          </ScrollView>
        </View>
      )}
      {!rows.length ? (
        <Panel c={c}>
          <Text style={[styles.section, { color: c.ink }]}>첫 걸음을 기다리고 있어요</Text>
          <Text style={[styles.bodyText, { color: c.muted }]}>챌린지를 만들고 하루를 남기면 여기에 나만의 흐름이 보여요.</Text>
          <Button c={c} label="＋ 새로운 챌린지" tone="primary" onPress={onCreate} />
        </Panel>
      ) : (
        <>
          <WarmPanel c={c}>
            <Text style={[styles.section, { color: c.ink }]}>걸어온 날들</Text>
            <Text style={[styles.caption, { color: c.muted }]}>챌린지 {items.length}개 · 성공 {total.successes}일 / 집계 {total.days}일</Text>
            {period !== 'all' && <Text style={[styles.caption, { color: c.muted }]}>진행 중은 오늘, 완료는 종료일 기준</Text>}
            <View style={styles.wrap}>
              <Metric c={c} label="전체 성공률" value={rate === null ? '—' : `${rate}%`} />
              <Metric c={c} label="기록률" value={total.days ? `${Math.round(100 * total.recorded / total.days)}%` : '—'} />
            </View>
            <Text style={[styles.caption, { color: c.muted }]}>누적 기록 {total.lifetimeRecorded}일 · 최고 연속 성공 {total.best}일</Text>
            {evaluation && <Assessment c={c} evaluation={evaluation} />}
            <Button c={c} label={showMore ? '계산 기준 접기' : '평균과 계산 기준 보기'} icon={showMore ? '↑' : '↓'} onPress={() => setShowMore(value => !value)} />
            {showMore && <>
              <View style={styles.wrap}>
                <Metric c={c} label="평균 성공률" value={total.withData ? `${Math.round(total.rates / total.withData)}%` : '—'} />
                <Metric c={c} label="최고 연속 성공 평균" value={total.withHistory ? `${(total.sumBest / total.withHistory).toFixed(1)}일` : '—'} />
              </View>
              <Text style={[styles.caption, { color: c.muted }]}>
                성공률과 기록률은 선택 기간으로 계산해요. 평균은 챌린지마다 같은 비중이에요. 진행 중이면 오늘부터, 완료했다면 마지막 목표일부터 거슬러 계산해요. 누적 기록과 최고 연속 성공은 전체 기록을 기준으로 표시해요.
              </Text>
              <Text style={[styles.caption, { color: c.muted }]}>
                평가는 기록 0일, 1~2일, 기록률 50% 미만을 먼저 구분해요. 그다음 성공률 40%, 65%, 85%, 95%를 기준으로 단계를 나눠요.
              </Text>
            </>}
            {evaluationError && <Text style={[styles.caption, { color: c.muted }]}>평가 문구를 불러오지 못했어요.</Text>}
          </WarmPanel>
          <Text accessibilityRole="header" style={[styles.section, { color: c.ink }]}>챌린지별 요약</Text>
          <View style={styles.wrap}>
            {([
              { value: 'all', label: '모두' }, { value: 'active', label: '진행 중' }, { value: 'completed', label: '완료' },
            ] as const).map(option => (
              <Button key={option.value} c={c} label={option.label} style={s.compact} selected={status === option.value}
                tone={status === option.value ? 'primary' : 'quiet'} onPress={() => onStatus(option.value)} />
            ))}
          </View>
          {status !== 'all' && <Text style={[styles.caption, { color: c.muted }]}>아래 목록만 필터링돼요.</Text>}
          {visibleRows.length === 0 && <Panel c={c}>
            <Text style={[styles.bodyText, { color: c.muted }]}>{status === 'active' ? '진행 중인 챌린지가 없어요.' : '완료한 챌린지가 아직 없어요.'}</Text>
          </Panel>}
          {visibleRows.map(({ challenge, stats, history }) => {
            const assessment = evaluationFor(evaluations, stats.recorded, stats.denominator, stats.successful);
            return (
              <Panel c={c} key={challenge.id}>
                <View style={styles.row}>
                  <ActionPressable accessibilityRole="button" accessibilityLabel={`${challenge.title} 캘린더로 이동`}
                    onPress={() => onChallenge(challenge.id)} style={[s.name, { backgroundColor: c.soft }]}>
                    <Text style={[styles.section, { color: c.accent, flexShrink: 1 }]}>
                      {challenge.id === primaryId ? '★ ' : ''}{challenge.title}
                    </Text>
                    <Text accessible={false} style={{ color: c.accent }}>›</Text>
                  </ActionPressable>
                  <Button c={c} label="상세" icon="›" accessibilityLabel={`${challenge.title} 상세`} onPress={() => onDetails(challenge.id)} />
                </View>
                <View style={styles.wrap}>
                  <Metric c={c} label="성공률" value={stats.denominator ? `${stats.rate}%` : '—'} />
                  <Metric c={c} label="최고 연속 성공" value={`${history.bestStreak}일`} />
                </View>
                <Text style={[styles.caption, { color: c.muted }]}>
                  {challenge.status === 'completed' ? `완료 · 종료일 ${stats.goalDate}` : `진행 중 · ${stats.elapsed}/${challenge.targetDays}일 차`} · 누적 기록 {history.recorded}일
                </Text>
                {challenge.plan && (
                  <View style={{ gap: 4 }}>
                    <Text style={[styles.caption, { color: c.accent }]}>내 다짐</Text>
                    <Text style={[styles.bodyText, { color: c.ink }]}>{challenge.plan.response}</Text>
                  </View>
                )}
                {!stats.denominator && period !== 'all' && stats.periodStart > stats.goalDate && (
                  <Text style={[styles.caption, { color: c.muted }]}>선택 기간이 목표일 이후예요. ‘전체’에서 기록을 볼 수 있어요.</Text>
                )}
                {assessment && <Assessment c={c} evaluation={assessment} />}
              </Panel>
            );
          })}
        </>
      )}
    </ScrollView>
  );
}

function Metric({ c, label, value }: { c: Palette; label: string; value: string }) {
  return (
    <View style={s.metric}>
      <Text style={[styles.caption, { color: c.muted }]}>{label}</Text>
      <Text style={[s.value, { color: c.ink }]}>{value}</Text>
    </View>
  );
}

function Assessment({ c, evaluation }: { c: Palette; evaluation: Evaluation }) {
  return (
    <View style={[s.assessment, { borderColor: c.line }]}>
      <Text style={[styles.bodyText, { color: c.accent, fontWeight: '800' }]}>{evaluation.title}</Text>
      <Text style={[styles.caption, { color: c.muted }]}>{evaluation.message}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  scroll: { flex: 1, minHeight: 0 },
  metric: { flexBasis: '45%', flexGrow: 1, minWidth: 0, paddingVertical: 4 },
  periodBar: { paddingVertical: 3, borderBottomWidth: 1 },
  periodScroller: { flexGrow: 0, minWidth: 0 },
  periodChips: { flexDirection: 'row', flexWrap: 'nowrap', alignItems: 'center', gap: 6 },
  periodChip: { flexShrink: 0, minHeight: 32, borderWidth: 1, borderRadius: 14, paddingHorizontal: 10,
    paddingVertical: 4, justifyContent: 'center' },
  compact: { minHeight: 30, minWidth: 38, paddingVertical: 3, paddingHorizontal: 9, borderRadius: 10 },
  name: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', gap: 7, alignItems: 'center',
    paddingHorizontal: 9, paddingVertical: 5, borderRadius: 12 },
  value: { fontSize: 25, fontWeight: '800', fontVariant: ['tabular-nums'] },
  assessment: { borderTopWidth: 1, paddingTop: 8, gap: 2 },
});
