import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { dayNumber } from '../domain/challenge';
import { styles, type Palette } from './ui';

type Point = { date: string; rate: number | null };
const HEIGHT = 96;
const LEVELS = [100, 75, 50, 25, 0];

export function HabitRateChart({ c, label, points }: { c: Palette; label: string; points: Point[] }) {
  const [width, setWidth] = useState(0);
  const first = points[0]?.date;
  const last = points.at(-1);
  if (!first || !last || last.rate === null) return null;
  const span = dayNumber(first, last.date) - 1;
  const values = points.flatMap(({ date, rate }) => rate === null ? [] : [{
    date, x: span ? (dayNumber(first, date) - 1) * width / span : width / 2,
    y: (100 - rate) * HEIGHT / 100,
  }]);
  const latest = values.at(-1);
  const middle = points[Math.floor(points.length / 2)].date;
  const ticks = span === 0 ? [first] : span < 7 ? [first, last.date] : [first, middle, last.date];
  const dateLabel = (date: string) => (span >= 365 ? date.slice(0, 7) : date.slice(5)).replace('-', '/');

  return <View accessible accessibilityLabel={label + ', ' + first + '부터 ' + last.date + '까지, 마지막 ' + last.rate + '%'} style={s.chart}>
    <View aria-hidden style={s.axes}>
      <View style={s.yLabels}>
        {LEVELS.map(level => <Text key={level} style={[s.axisText, { color: c.muted, top: (100 - level) * HEIGHT / 100 - 6 }]}>{level}%</Text>)}
      </View>
      <View style={s.plot} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
        {LEVELS.map(level => <View key={level} style={[s.rule, { top: (100 - level) * HEIGHT / 100, backgroundColor: c.line }]} />)}
        {width > 0 && values.slice(1).map((end, index) => {
          const start = values[index];
          const dx = end.x - start.x;
          const dy = end.y - start.y;
          const length = Math.hypot(dx, dy);
          return <View key={end.date} style={[s.segment, {
            left: (start.x + end.x - length) / 2, top: (start.y + end.y) / 2 - 1, width: length,
            backgroundColor: c.accent, transform: [{ rotate: Math.atan2(dy, dx) + 'rad' }],
          }]} />;
        })}
        {width > 0 && latest && <View style={[s.dot, { left: latest.x - 3, top: latest.y - 3, backgroundColor: c.accent }]} />}
      </View>
    </View>
    <View aria-hidden style={[s.xLabels, ticks.length === 1 && s.singleDate]}>
      {ticks.map(date => <Text key={date} style={[styles.caption, { color: c.muted }]}>{dateLabel(date)}</Text>)}
    </View>
  </View>;
}

const s = StyleSheet.create({
  chart: { paddingTop: 9, paddingRight: 5, gap: 6 },
  axes: { flexDirection: 'row', height: HEIGHT, gap: 6 },
  yLabels: { width: 34 },
  axisText: { position: 'absolute', right: 0, fontSize: 10, lineHeight: 12, fontVariant: ['tabular-nums'] },
  plot: { flex: 1, position: 'relative' },
  rule: { position: 'absolute', left: 0, right: 0, height: 1 },
  segment: { position: 'absolute', height: 2, borderRadius: 1 },
  dot: { position: 'absolute', width: 6, height: 6, borderRadius: 3 },
  xLabels: { marginLeft: 40, flexDirection: 'row', justifyContent: 'space-between' },
  singleDate: { justifyContent: 'center' },
});
