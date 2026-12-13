import React, { useMemo, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import {
  addDays, dayNumber, HABIT_COLORS, isPausedOn, mondayIndex, type DayRecord, type Habit, type HabitColor,
} from '../domain/challenge';
import { Icon } from './Icon';
import { ActionPressable, styles, type Palette } from './ui';

export const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'];
const CELL = 12;
const GAP = 3;
const COLUMN = CELL + GAP;

export function habitPalette(c: Palette, isDark: boolean, colorId: HabitColor): Palette {
  const color = HABIT_COLORS.find(option => option.id === colorId) ?? HABIT_COLORS[0];
  const accent = isDark ? color.dark : color.light;
  return { ...c, accent, onAccent: isDark ? '#162121' : '#ffffff', soft: blend(c.surface, accent, isDark ? 0.16 : 0.1) };
}

export function blend(background: string, accent: string, opacity: number) {
  const first = Number.parseInt(background.slice(1), 16);
  const second = Number.parseInt(accent.slice(1), 16);
  const rgb = [16, 8, 0].map(shift => {
    const from = (first >> shift) & 255;
    const to = (second >> shift) & 255;
    return Math.round(from + (to - from) * opacity).toString(16).padStart(2, '0');
  });
  return `#${rgb.join('')}`;
}

export function practiceShade(c: Palette, count: number) {
  return blend(c.surface, c.accent, [0.28, 0.48, 0.69, 1][Math.min(count, 4) - 1]);
}

export function emptyDayColor(isDark: boolean) { return isDark ? '#4B4347' : '#E9E4E2'; }

export function dayTextColor(background: string) {
  const rgb = Number.parseInt(background.slice(1), 16);
  const [r, g, b] = [16, 8, 0].map(shift => {
    const value = ((rgb >> shift) & 255) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return r * 0.2126 + g * 0.7152 + b * 0.0722 >= 0.179 ? '#1a1618' : '#ffffff';
}

export function ColorPicker({ c, isDark, value, onChange, disabled }: {
  c: Palette; isDark: boolean; value: HabitColor; onChange: (color: HabitColor) => void; disabled?: boolean;
}) {
  return <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel="습관 색상">
    {HABIT_COLORS.map(color => {
      const selected = color.id === value;
      const tone = isDark ? color.dark : color.light;
      return <ActionPressable key={color.id} accessibilityRole="radio" accessibilityLabel={color.label}
        accessibilityState={{ checked: selected, disabled }} aria-checked={selected} disabled={disabled}
        onPress={() => onChange(color.id)} style={s.colorChoice}>
        <View style={[s.swatch, { backgroundColor: tone, borderColor: selected ? c.ink : tone }]}>
          {selected && <Icon name="check" color={isDark ? '#162121' : '#ffffff'} size={16} />}
        </View>
        <Text style={[styles.caption, { color: c.ink }]}>{color.label}</Text>
      </ActionPressable>;
    })}
  </View>;
}

function yearGrid(year: number) {
  const first = `${year}-01-01`;
  const last = `${year}-12-31`;
  const monday = addDays(first, -mondayIndex(first));
  const weeks = Math.ceil(dayNumber(monday, last) / 7);
  const columns = Array.from({ length: weeks }, (_, column) => Array.from({ length: 7 }, (_, row) => addDays(monday, column * 7 + row)));
  const labels = Array.from({ length: 12 }, (_, month) => ({
    month: month + 1,
    column: Math.floor((dayNumber(monday, `${year}-${String(month + 1).padStart(2, '0')}-01`) - 1) / 7),
  }));
  return { columns, labels, monday, first, last };
}

export const HabitYearGraph = React.memo(function HabitYearGraph({ c, isDark, habit, records, today, year, onOpen }: {
  c: Palette; isDark: boolean; habit: Habit; records: DayRecord[]; today: string; year: number; onOpen: () => void;
}) {
  const grid = useMemo(() => yearGrid(year), [year]);
  const counts = useMemo(() => new Map(records.map(record => [record.date, record.count])), [records]);
  const scroll = useRef<ScrollViewInstance>(null);
  const initial = useRef<number | undefined>(undefined);
  const viewport = useRef(0);
  const content = useRef(0);
  const width = grid.columns.length * COLUMN - GAP;
  function positionGraph() {
    if (!viewport.current || !content.current || initial.current === year) return;
    initial.current = year;
    if (today < grid.first || today > grid.last) return;
    const todayCol = Math.floor((dayNumber(grid.monday, today) - 1) / 7);
    scroll.current?.scrollTo({ x: Math.max(0, Math.min(width - viewport.current, (todayCol + 2) * COLUMN - viewport.current)), animated: false });
  }

  return <View style={s.graph}>
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={s.dayLabels}>
      {WEEKDAYS.map(day => <Text key={day} style={[s.axis, { color: c.muted }]}>{day}</Text>)}
    </View>
    <ScrollView ref={scroll} horizontal nestedScrollEnabled showsHorizontalScrollIndicator
      onLayout={event => { viewport.current = event.nativeEvent.layout.width; positionGraph(); }}
      onContentSizeChange={value => { content.current = value; positionGraph(); }}
      style={s.graphScroll} contentContainerStyle={s.graphScrollBody}>
      <Pressable testID="habit-year-graph" onPress={onOpen} accessible={false} tabIndex={-1} style={{ width }}>
        <View style={s.monthLabels} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {grid.labels.map(({ month, column }) => <Text key={month} style={[s.monthLabel, { left: column * COLUMN, color: c.muted }]}>{month}월</Text>)}
        </View>
        <View style={s.columns} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {grid.columns.map(week => <View key={week[0]} style={s.week}>
            {week.map(date => {
              const count = counts.get(date);
              const inRange = date >= grid.first && date <= grid.last && date >= habit.startDate && date <= today;
              const color = !inRange ? 'transparent' : count ? practiceShade(c, count) : isPausedOn(habit, date) ? 'transparent' : emptyDayColor(isDark);
              return <View key={date} style={[s.cell, { backgroundColor: color }]} />;
            })}
          </View>)}
        </View>
      </Pressable>
    </ScrollView>
  </View>;
});

const s = StyleSheet.create({
  colorChoice: { minWidth: 53, minHeight: 58, alignItems: 'center', justifyContent: 'center', gap: 3, borderRadius: 10 },
  swatch: { width: 29, height: 29, borderRadius: 16, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  graph: { flexDirection: 'row', gap: 6, minWidth: 0 },
  dayLabels: { paddingTop: 20, gap: GAP },
  axis: { width: 20, height: CELL, lineHeight: CELL, fontSize: 9, textAlign: 'center' },
  graphScroll: { flex: 1, minWidth: 0 },
  graphScrollBody: { paddingBottom: 7 },
  monthLabels: { height: 20 },
  monthLabel: { position: 'absolute', top: 0, fontSize: 10, fontWeight: '600' },
  columns: { flexDirection: 'row', gap: GAP },
  week: { gap: GAP },
  cell: { width: CELL, height: CELL, borderRadius: 3 },
});
