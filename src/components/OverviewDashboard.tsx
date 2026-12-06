import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { evaluationFor, type Evaluation } from '../content/evaluations';
import { listEvaluations } from '../data/database';
import { dashboardChallengeStats, NO_RECORDS_LABEL, SUCCESS_RATE_BASIS, successRateBasis, type Challenge, type DashboardPeriod, type DayRecord } from '../domain/challenge';
import { Icon } from './Icon';
import { ActionPressable, Button, Panel, styles, WarmPanel, type Palette } from './ui';

export type DashboardStatus = 'all' | Challenge['status'];

const PERIOD_FILTERS = [
  { value: 7, label: '최근 7일' }, { value: 30, label: '최근 30일' }, { value: 'all', label: '전체' },
] as const;
const STATUS_FILTERS = [
  { value: 'all', label: '모두' }, { value: 'active', label: '진행 중' }, { value: 'completed', label: '완료' },
] as const;

function DashboardFilters<Value extends string | number>({ c, label, options, value, onChange }: {
  c: Palette; label: string; options: readonly { value: Value; label: string }[]; value: Value; onChange: (value: Value) => void;
}) {
  return (
    <View accessibilityRole="group" accessibilityLabel={label} style={s.filterRow}>
      {options.map(option => {
        const selected = option.value === value;
        return <Button key={option.value} c={c} label={option.label} pressed={selected}
          tone={selected ? 'primary' : 'outline'}
          style={[s.filterButton, { borderColor: selected ? c.accent : c.line }]} onPress={() => onChange(option.value)} />;
      })}
    </View>
  );
}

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
      <Text accessibilityRole="header" style={[styles.title, s.title, { color: c.ink }]}>전체 기록</Text>
      {rows.length > 0 && (
        <View style={[s.periodBar, { backgroundColor: c.bg }]}>
          <DashboardFilters c={c} label="전체 기록 집계 기간" options={PERIOD_FILTERS} value={period} onChange={onPeriod} />
        </View>
      )}
      {!rows.length ? (
        <Panel c={c}>
          <Text style={[styles.section, { color: c.ink }]}>첫 걸음을 기다리고 있어요</Text>
          <Text style={[styles.bodyText, { color: c.muted }]}>챌린지를 만들고 하루를 남기면 여기에 나만의 흐름이 보여요.</Text>
          <Button c={c} label="새로운 챌린지" icon="plus" tone="primary" onPress={onCreate} />
        </Panel>
      ) : (
        <>
          <WarmPanel c={c}>
            <Text style={[styles.section, { color: c.ink }]}>걸어온 날들</Text>
            <Text style={[styles.caption, { color: c.muted }]}>챌린지 {items.length}개{total.days ? ` · ${successRateBasis({ successful: total.successes, denominator: total.days })}` : ''}</Text>
            {period !== 'all' && <Text style={[styles.caption, { color: c.muted }]}>진행 중은 오늘, 완료는 종료일 기준</Text>}
            <View style={styles.wrap}>
              <Metric c={c} label="전체 성공률" value={rate === null ? NO_RECORDS_LABEL : `${rate}%`} />
              <Metric c={c} label="기록률" value={total.days ? `${Math.round(100 * total.recorded / total.days)}%` : NO_RECORDS_LABEL} />
            </View>
            {total.days > 0 && <Text style={[styles.caption, { color: c.muted }]}>{SUCCESS_RATE_BASIS}</Text>}
            <Text style={[styles.caption, { color: c.muted }]}>누적 기록 {total.lifetimeRecorded}일 · 최고 연속 성공 {total.best}일</Text>
            {evaluation && <Assessment c={c} evaluation={evaluation} />}
            <Button c={c} label={showMore ? '계산 기준 접기' : '평균과 계산 기준 보기'} icon={showMore ? 'chevron-up' : 'chevron-down'} onPress={() => setShowMore(value => !value)} />
            {showMore && <>
              <View style={styles.wrap}>
              <Metric c={c} label="평균 성공률" value={total.withData ? `${Math.round(total.rates / total.withData)}%` : NO_RECORDS_LABEL} />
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
          <DashboardFilters c={c} label="챌린지 상태 필터" options={STATUS_FILTERS} value={status} onChange={onStatus} />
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
                    <Icon name={challenge.id === primaryId ? 'star-filled' : 'star'} size={15}
                      color={challenge.id === primaryId ? c.primaryStar : c.muted} />
                    <Text style={[styles.section, s.challengeName, { color: c.accent }]}>
                      {challenge.title}
                    </Text>
                    <Icon name="chevron-right" size={15} color={c.accent} />
                  </ActionPressable>
                  <Button c={c} label="상세" icon="chevron-right" tone="outline" accessibilityLabel={`${challenge.title} 상세`} onPress={() => onDetails(challenge.id)} />
                </View>
                <View style={styles.wrap}>
                  <Metric c={c} label="성공률" value={stats.denominator ? `${stats.rate}%` : NO_RECORDS_LABEL} />
                  <Metric c={c} label="최고 연속 성공" value={`${history.bestStreak}일`} />
                </View>
                {stats.denominator > 0 && <Text style={[styles.caption, { color: c.muted }]}>{successRateBasis(stats)}</Text>}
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
      <Text style={[value === NO_RECORDS_LABEL ? styles.section : s.value, { color: c.ink }]}>{value}</Text>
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
  title: { lineHeight: 36 },
  periodBar: { paddingBottom: 16 },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  filterButton: { width: 76, borderWidth: 1, borderRadius: 14, paddingHorizontal: 5 },
  name: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: 'row', gap: 7, alignItems: 'center',
    paddingHorizontal: 9, paddingVertical: 5, borderRadius: 12 },
  challengeName: { flex: 1, minWidth: 0 },
  value: { fontSize: 25, fontWeight: '800', fontVariant: ['tabular-nums'] },
  assessment: { borderTopWidth: 1, paddingTop: 8, gap: 2 },
});
