import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { evaluationFor, type Evaluation } from '../content/evaluations';
import { listEvaluations } from '../data/database';
import { challengeStats, dashboardPeriodStart, NO_RECORDS_LABEL, SUCCESS_RATE_BASIS, successRateBasis, type Challenge, type DashboardPeriod, type DayRecord } from '../domain/challenge';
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
  const scroller = useRef<ScrollViewInstance>(null);
  function choosePeriod(next: DashboardPeriod) {
    if (next === period) return;
    scroller.current?.scrollTo({ y: 0, animated: false });
    onPeriod(next);
  }
  useEffect(() => {
    let active = true;
    listEvaluations()
      .then(rows => { if (active) setEvaluations(rows); })
      .catch(() => { if (active) setEvaluationError(true); });
    return () => { active = false; };
  }, []);

  const periodStart = dashboardPeriodStart(today, period);
  const historyRows = useMemo(() =>
    items.map(challenge => ({
      challenge,
      history: challengeStats(challenge, records[challenge.id] ?? [], today),
    })),
  [items, records, today]);
  const rows = useMemo(() => historyRows
    .filter(({ challenge, history }) => !periodStart || (challenge.startDate <= today && history.goalDate >= periodStart))
    .map(row => ({
      ...row,
      stats: periodStart ? challengeStats(row.challenge, records[row.challenge.id] ?? [], today, periodStart) : row.history,
    })), [historyRows, periodStart, records, today]);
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
    <View style={s.scroll}>
      <View style={[s.header, { backgroundColor: c.bg, borderBottomColor: c.line }]}>
        <Text accessibilityRole="header" style={[styles.title, s.title, { color: c.ink }]}>전체 기록</Text>
        {items.length > 0 && (
          <View style={s.periodBar}>
            <DashboardFilters c={c} label="전체 기록 집계 기간" options={PERIOD_FILTERS} value={period} onChange={choosePeriod} />
            {periodStart && <Text style={[styles.caption, { color: c.muted }]}>{periodStart} ~ {today}</Text>}
          </View>
        )}
      </View>
      <ScrollView ref={scroller} style={s.scroll} contentContainerStyle={styles.body}>
      {!items.length ? (
        <Panel c={c}>
          <Text style={[styles.section, { color: c.ink }]}>첫 걸음을 기다리고 있어요</Text>
          <Text style={[styles.bodyText, { color: c.muted }]}>챌린지를 만들고 하루를 남기면 여기에 나만의 흐름이 보여요.</Text>
          <Button c={c} label="새로운 챌린지" icon="plus" tone="primary" onPress={onCreate} />
        </Panel>
      ) : !rows.length ? (
        <Panel c={c}>
          <Text style={[styles.section, { color: c.ink }]}>이 기간에 해당하는 챌린지가 없어요</Text>
          <Button c={c} label="전체 기간 보기" onPress={() => choosePeriod('all')} />
        </Panel>
      ) : (
        <>
          <WarmPanel c={c}>
            <Text accessibilityRole="header" style={[styles.section, { color: c.ink }]}>모든 챌린지 요약</Text>
            <Text style={[styles.caption, { color: c.muted }]}>챌린지 {rows.length}개{total.days ? ` · ${successRateBasis({ successful: total.successes, denominator: total.days })}` : ''}</Text>
            <View style={styles.wrap}>
              <Metric c={c} label="전체 성공률" value={rate === null ? NO_RECORDS_LABEL : `${rate}%`} />
              <Metric c={c} label="기록률" value={total.days ? `${Math.round(100 * total.recorded / total.days)}%` : NO_RECORDS_LABEL} />
            </View>
            {total.days > 0 && <Text style={[styles.caption, { color: c.muted }]}>{SUCCESS_RATE_BASIS}</Text>}
            <Text style={[styles.caption, { color: c.muted }]}>누적 기록 {total.lifetimeRecorded}일 · 전체 기간 최고 연속 성공 {total.best}일</Text>
            {evaluation && <Assessment c={c} evaluation={evaluation} />}
            <Button c={c} label={showMore ? '계산 기준 접기' : '평균과 계산 기준 보기'} icon={showMore ? 'chevron-up' : 'chevron-down'} onPress={() => setShowMore(value => !value)} />
            {showMore && <>
              <View style={styles.wrap}>
              <Metric c={c} label="평균 성공률" value={total.withData ? `${Math.round(total.rates / total.withData)}%` : NO_RECORDS_LABEL} />
                <Metric c={c} label="전체 기간 최고 연속 성공 평균" value={total.withHistory ? `${(total.sumBest / total.withHistory).toFixed(1)}일` : '—'} />
              </View>
              <Text style={[styles.caption, { color: c.muted }]}>
                선택 기간과 겹치는 챌린지를 집계해요. 성공률과 기록률은 기간 안의 기록으로 계산하고, 평균은 챌린지마다 같은 비중이에요. 누적 기록과 최고 연속 성공은 해당 챌린지의 전체 기록을 기준으로 표시해요.
              </Text>
              <Text style={[styles.caption, { color: c.muted }]}>
                평가는 기록 0일, 1~2일, 기록률 50% 미만을 먼저 구분해요. 그다음 성공률 40%, 65%, 85%, 95%를 기준으로 단계를 나눠요.
              </Text>
            </>}
            {evaluationError && <Text style={[styles.caption, { color: c.muted }]}>평가 문구를 불러오지 못했어요.</Text>}
          </WarmPanel>
          <View style={s.listHeader}>
            <Text accessibilityRole="header" style={[styles.section, { color: c.ink }]}>챌린지별 요약</Text>
            <DashboardFilters c={c} label="챌린지별 요약 상태 필터" options={STATUS_FILTERS} value={status} onChange={onStatus} />
          </View>
          {visibleRows.length === 0 && <Panel c={c}>
            <Text style={[styles.bodyText, { color: c.muted }]}>{status === 'active' ? '이 기간에 진행 중인 챌린지가 없어요.' : '이 기간에 완료 상태인 챌린지가 없어요.'}</Text>
            <Button c={c} label="모든 상태 보기" onPress={() => onStatus('all')} />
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
                  <Metric c={c} label="전체 기간 최고 연속 성공" value={`${history.bestStreak}일`} />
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
                {assessment && <Assessment c={c} evaluation={assessment} />}
              </Panel>
            );
          })}
        </>
      )}
      </ScrollView>
    </View>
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
  header: { paddingHorizontal: 18, paddingTop: 4, paddingBottom: 12, gap: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  periodBar: { gap: 6 },
  listHeader: { gap: 8 },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  filterButton: { width: 76, borderWidth: 1, borderRadius: 14, paddingHorizontal: 5 },
  name: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: 'row', gap: 7, alignItems: 'center',
    paddingHorizontal: 9, paddingVertical: 5, borderRadius: 12 },
  challengeName: { flex: 1, minWidth: 0 },
  value: { fontSize: 25, fontWeight: '800', fontVariant: ['tabular-nums'] },
  assessment: { borderTopWidth: 1, paddingTop: 8, gap: 2 },
});
