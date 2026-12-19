import { t, formatDate, getLocale, getLanguage } from '../i18n';
import React, { useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { dayNumber, type RatePeriod } from '../domain/challenge';
import { Icon } from './Icon';
import { ActionPressable, Button, CONTROL_HEIGHT, SelectionGroup, styles, type Palette } from './ui';

type Point = { date: string; rate: number | null };
type Series = { id: number; label: string; color: string; points: Point[]; archived?: boolean };
const LEVELS = [100, 75, 50, 25, 0];
const RATE_PERIOD_OPTIONS = [
  { value: 7, label: '최근 7일' },
  { value: 30, label: '최근 30일' },
  { value: 'all', label: '전체 기간' },
] as const;

export function HabitRatePeriodPicker({ c, period, onPeriod }: { c: Palette; period: RatePeriod; onPeriod: (value: RatePeriod) => void }) {
  return <SelectionGroup<RatePeriod> c={c} accessibilityLabel={t('집계 기간')}
    options={RATE_PERIOD_OPTIONS.map(option => ({ ...option, label: t(option.label) }))} value={period} onChange={onPeriod} />;
}

export function HabitRateChart({ c, label, dates, series }: { c: Palette; label: string; dates: string[]; series: Series[] }) {
  const [width, setWidth] = useState(0);
  const { fontScale } = useWindowDimensions();
  const chartScale = Math.max(fontScale, 1);
  const axisWidth = Math.ceil(38 * chartScale);
  const axisLineHeight = Math.ceil(14 * chartScale);
  const [hiddenIds, setHiddenIds] = useState<ReadonlySet<number>>(() => new Set());
  const first = dates[0];
  const last = dates.at(-1);
  const compare = series.length > 1;
  const height = Math.ceil((compare ? 154 : 96) * chartScale);
  const available = series.filter(item => item.points.at(-1)?.rate != null);
  if (!first || !last || !available.length) {
    return <Text style={[styles.caption, { color: c.muted }]}>{t('선택한 기간에 집계할 실천율이 없어요.')}</Text>;
  }
  const visible = compare ? available.filter(item => !hiddenIds.has(item.id)) : available;
  function toggleSeries(id: number) {
    setHiddenIds(current => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  const span = dayNumber(first, last) - 1;
  const middle = dates[Math.floor(dates.length / 2)];
  const allTicks = span === 0 ? [first] : span < 7 ? [first, last] : [first, middle, last];
  const crossesYear = first.slice(0, 4) !== last.slice(0, 4);
  const dateLabel = (date: string) => {
    if (getLanguage() !== 'ko') {
      return new Intl.DateTimeFormat(getLocale(), { ...(span >= 365 || crossesYear ? { year: 'numeric' } : {}),
        month: 'short', ...(span < 365 ? { day: 'numeric' } : {}), timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
    }
    if (span >= 365) return date.slice(0, 7).replace('-', '/');
    return (crossesYear ? date.slice(2) : date.slice(5)).replace(/-/g, '/');
  };
  const tickSpace = Math.max(...allTicks.map(date => dateLabel(date).length)) * 8 * chartScale + 6;
  const ticks = width > 0 && allTicks.length > 2 && tickSpace * allTicks.length > width ? [first, last] : allTicks;
  const chartSummary = visible.length === 1
    ? t('{0}, 마지막 실천율 {1}%', visible[0].label, visible[0].points.at(-1)?.rate)
    : t('습관 {0}개의 실천율', visible.length);

  return <View style={s.section}>
    <View accessible accessibilityLabel={t('{0}, {1}부터 {2}까지, {3}', label, formatDate(first), formatDate(last), chartSummary)} style={[s.chart, { paddingTop: Math.ceil(9 * chartScale), gap: Math.ceil(8 * chartScale) }]}>
      <View aria-hidden style={[s.axes, { height }]}>
        <View style={{ width: axisWidth }}>
          {LEVELS.map(level => <Text key={level} style={[s.axisText, {
            color: c.muted, top: (100 - level) * height / 100 - axisLineHeight / 2,
          }]}>{level}%</Text>)}
        </View>
        <View style={s.plot} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
          {LEVELS.map(level => <View key={level} style={[s.rule, { top: (100 - level) * height / 100, backgroundColor: c.line }]} />)}
          {visible.length === 0 && <View style={s.empty}><Text style={[styles.caption, { color: c.muted }]}>{t('비교할 습관을 선택해 주세요.')}</Text></View>}
          {width > 0 && visible.map(item => <SeriesLine key={item.id} item={item} first={first} span={span} width={width} height={height} />)}
        </View>
      </View>
      <View aria-hidden style={[s.xLabels, { marginLeft: axisWidth + 6 }, ticks.length === 1 && s.singleDate]}>
        {ticks.map((date, index) => <Text key={date} style={[styles.caption, s.tickLabel, {
          color: c.muted, textAlign: ticks.length === 1 ? 'center' : index === 0 ? 'left' : index === ticks.length - 1 ? 'right' : 'center',
        }]}>{dateLabel(date)}</Text>)}
      </View>
    </View>
    {compare && <View style={s.legend}>
      <View style={styles.row}>
        <Text style={[styles.caption, { color: c.muted, flex: 1 }]}>{t('범례를 눌러 비교할 습관을 고르세요.')}</Text>
        {visible.length < available.length && <Button c={c} label={t('모두 표시')} onPress={() => setHiddenIds(new Set())} />}
      </View>
      <View style={styles.wrap}>
        {series.map(item => {
          const rate = item.points.at(-1)?.rate;
          const selected = rate != null && !hiddenIds.has(item.id);
          const rateLabel = rate == null ? t('집계 전') : `${rate}%`;
          return <ActionPressable key={item.id} accessibilityRole="checkbox" accessibilityLabel={`${item.label}${item.archived ? t(', 보관 중') : ""}, ${rateLabel}`}
            accessibilityState={{ checked: selected, disabled: rate == null }} aria-checked={selected}
            disabled={rate == null}
            onPress={() => toggleSeries(item.id)}
            style={[s.legendItem, { borderColor: selected ? item.color : c.line, backgroundColor: selected ? c.soft : c.surface }]}>
            <View style={[s.sample, { backgroundColor: selected ? item.color : c.line }]} />
            {item.archived && <Icon name="archive" color={c.accent} size={15} />}
            <Text numberOfLines={1} style={[styles.caption, s.legendLabel, { color: c.ink }]}>{item.label}</Text>
            <Text style={[styles.caption, { color: c.muted }]}>{rateLabel}</Text>
          </ActionPressable>;
        })}
      </View>
    </View>}
  </View>;
}

function SeriesLine({ item, first, span, width, height }: { item: Series; first: string; span: number; width: number; height: number }) {
  const values = item.points.flatMap(({ date, rate }) => rate === null ? [] : [{
    date, x: span ? (dayNumber(first, date) - 1) * width / span : width / 2,
    y: (100 - rate) * height / 100,
  }]);
  const latest = values.at(-1);
  return <>
    {values.slice(1).map((end, index) => {
      const start = values[index];
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const length = Math.hypot(dx, dy);
      return <View key={end.date} style={[s.segment, {
        left: (start.x + end.x - length) / 2, top: (start.y + end.y) / 2 - 1, width: length,
        backgroundColor: item.color, transform: [{ rotate: Math.atan2(dy, dx) + 'rad' }],
      }]} />;
    })}
    {latest && <View style={[s.dot, { left: latest.x - 3, top: latest.y - 3, backgroundColor: item.color }]} />}
  </>;
}

const s = StyleSheet.create({
  section: { gap: 10 },
  chart: { paddingRight: 5 },
  axes: { flexDirection: 'row', gap: 6 },
  axisText: { position: 'absolute', right: 0, fontSize: 11, lineHeight: 14, includeFontPadding: false, fontVariant: ['tabular-nums'] },
  plot: { flex: 1, position: 'relative' },
  empty: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  rule: { position: 'absolute', left: 0, right: 0, height: 1 },
  segment: { position: 'absolute', height: 2, borderRadius: 1 },
  dot: { position: 'absolute', width: 6, height: 6, borderRadius: 3 },
  xLabels: { flexDirection: 'row', justifyContent: 'space-between', gap: 4 },
  tickLabel: { flexShrink: 1, minWidth: 0, fontVariant: ['tabular-nums'] },
  singleDate: { justifyContent: 'center' },
  legend: { gap: 6 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: CONTROL_HEIGHT.auxiliary, maxWidth: '100%',
    paddingHorizontal: 8, borderWidth: 1, borderRadius: 10 },
  legendLabel: { flexShrink: 1, minWidth: 0 },
  sample: { width: 14, height: 3, borderRadius: 2 },
});
