import React, { useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  addDays, dayNumber, DEFAULT_HABIT_COLOR, HABIT_COLORS, isPausedOn, mondayIndex, type DayRecord, type Habit, type HabitColor,
} from '../domain/challenge';
import { Icon } from './Icon';
import { ActionPressable, styles, type Palette } from './ui';

export const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'];
const CELL = 12;
const GAP = 3;
const COLUMN = CELL + GAP;
const WEEKS_PER_PAGE = 13;
const PAGE_WIDTH = WEEKS_PER_PAGE * COLUMN;
const INITIAL_PAGES = 4;

const FALLBACK_HABIT_COLOR = HABIT_COLORS.find(option => option.id === DEFAULT_HABIT_COLOR) ?? HABIT_COLORS[0];

export function habitPalette(c: Palette, isDark: boolean, colorId: HabitColor): Palette {
  const color = HABIT_COLORS.find(option => option.id === colorId) ?? FALLBACK_HABIT_COLOR;
  const accent = isDark ? color.dark : color.light;
  return { ...c, accent, onAccent: isDark ? '#162121' : '#ffffff', soft: blend(c.surface, accent, isDark ? 0.16 : 0.1) };
}

export function blend(background: string, accent: string, opacity: number) {
  const channels = (color: string) => color.startsWith('#')
    ? [1, 3, 5].map(offset => Number.parseInt(color.slice(offset, offset + 2), 16))
    : color.slice(color.indexOf('(') + 1).split(',').slice(0, 3).map(Number);
  const target = channels(accent);
  const rgb = channels(background).map((from, index) => {
    const to = target[index];
    return Math.round(from + (to - from) * opacity).toString(16).padStart(2, '0');
  });
  return `#${rgb.join('')}`;
}

export function practiceShade(c: Palette, count: number) {
  return blend(c.surface, c.accent, [0.5, 0.65, 0.81, 1][Math.min(count, 4) - 1]);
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
      const theme = habitPalette(c, isDark, color.id);
      return <ActionPressable key={color.id} accessibilityRole="radio" accessibilityLabel={color.label}
        accessibilityState={{ checked: selected, disabled }} aria-checked={selected} disabled={disabled}
        onPress={() => onChange(color.id)} style={[s.colorChoice, { borderColor: selected ? theme.accent : c.line,
          backgroundColor: selected ? theme.soft : c.surface }]}>
        <View style={s.sample} aria-hidden>
          {[0, 1, 3, 2, 4, 1].map((count, index) => <View key={index} style={[s.sampleCell, {
            backgroundColor: count ? practiceShade(theme, count) : emptyDayColor(isDark),
          }]} />)}
        </View>
        {selected && <View style={[s.sampleCheck, { backgroundColor: theme.accent }]}>
          <Icon name="check" color={theme.onAccent} size={9} />
        </View>}
        <Text style={[styles.caption, { color: c.ink }]}>{color.label}</Text>
      </ActionPressable>;
    })}
  </View>;
}

export const HabitHistoryGraph = React.memo(function HabitHistoryGraph({ c, isDark, habit, records, today, onOpen, onLongPress }: {
  c: Palette; isDark: boolean; habit: Habit; records: DayRecord[]; today: string; onOpen: (date: string) => void; onLongPress?: () => void;
}) {
  const [loadedPages, setLoadedPages] = useState(INITIAL_PAGES);
  const [visibleYear, setVisibleYear] = useState(today.slice(0, 4));
  const viewport = useRef(0);
  const position = useRef(0);
  const latestWeek = addDays(today, -mondayIndex(today));
  const firstWeek = addDays(habit.startDate, -mondayIndex(habit.startDate));
  const totalWeeks = Math.max(1, (dayNumber(firstWeek, latestWeek) - 1) / 7 + 1);
  const pageCount = Math.ceil(totalWeeks / WEEKS_PER_PAGE);
  const loadedCount = Math.min(loadedPages, pageCount);
  const pages = useMemo(() => Array.from({ length: loadedCount }, (_, index) => index), [loadedCount]);
  const counts = useMemo(() => new Map(records.map(record => [record.date, record.count])), [records]);

  function updateYear(offset: number, width: number) {
    const week = Math.min(totalWeeks - 1, Math.floor((Math.max(0, offset) + Math.min(width, totalWeeks * COLUMN) / 2) / COLUMN));
    const lastDay = addDays(latestWeek, 6 - week * 7);
    setVisibleYear((lastDay > today ? today : lastDay).slice(0, 4));
  }

  return <View style={s.graph}>
    <View style={s.dayLabels}>
      <Text testID="habit-graph-year" accessibilityLabel={`${visibleYear}년 기록`} style={[s.yearLabel, { color: c.accent }]}>{visibleYear}</Text>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={s.week}>
        {WEEKDAYS.map(day => <Text key={day} style={[s.axis, { color: c.muted }]}>{day}</Text>)}
      </View>
    </View>
    <FlatList testID="habit-history-scroll" horizontal inverted nestedScrollEnabled showsHorizontalScrollIndicator
      data={pages} keyExtractor={String} initialNumToRender={INITIAL_PAGES} windowSize={5} removeClippedSubviews={false}
      onEndReachedThreshold={0.65} onEndReached={() => setLoadedPages(current => Math.min(pageCount, current + INITIAL_PAGES))}
      getItemLayout={(_, index) => ({ index, length: Math.min(WEEKS_PER_PAGE, totalWeeks - index * WEEKS_PER_PAGE) * COLUMN, offset: index * PAGE_WIDTH })}
      onLayout={event => {
        viewport.current = event.nativeEvent.layout.width;
        updateYear(position.current, viewport.current);
      }}
      onScroll={event => {
        position.current = event.nativeEvent.contentOffset.x;
        updateYear(position.current, viewport.current);
      }} scrollEventThrottle={32} style={s.graphScroll} contentContainerStyle={s.graphScrollBody}
      renderItem={({ item: page }) => {
        const newest = page * WEEKS_PER_PAGE;
        const weeks = Math.min(WEEKS_PER_PAGE, totalWeeks - newest);
        const end = addDays(latestWeek, 6 - newest * 7);
        return <Pressable testID="habit-history-page" onPress={() => onOpen(end > today ? today : end)}
          onLongPress={onLongPress} accessible={false} tabIndex={-1} style={s.columns}>
          {Array.from({ length: weeks }, (_, index) => {
            const monday = addDays(latestWeek, -(newest + weeks - 1 - index) * 7);
            const dates = WEEKDAYS.map((_, day) => addDays(monday, day));
            const label = dates.find(date => date >= habit.startDate && date <= today && (date.endsWith('-01') || date === habit.startDate));
            return <View key={monday} style={s.column} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <View style={s.monthLabels}>{label && <Text style={[s.monthLabel, { color: c.muted }]}>{Number(label.slice(5, 7))}월</Text>}</View>
              <View style={s.week}>{dates.map(date => {
                const count = counts.get(date);
                const color = date < habit.startDate || date > today ? 'transparent'
                  : count ? practiceShade(c, count) : isPausedOn(habit, date) ? 'transparent' : emptyDayColor(isDark);
                return <View key={date} style={[s.cell, { backgroundColor: color }]} />;
              })}</View>
            </View>;
          })}
        </Pressable>;
      }} />
  </View>;
});

const s = StyleSheet.create({
  colorChoice: { minWidth: 53, minHeight: 58, padding: 4, alignItems: 'center', justifyContent: 'center',
    gap: 4, borderRadius: 10, borderWidth: 1 },
  sample: { width: 28, flexDirection: 'row', flexWrap: 'wrap', gap: 2 },
  sampleCell: { width: 8, height: 8, borderRadius: 2 },
  sampleCheck: { position: 'absolute', top: 2, right: 2, width: 12, height: 12, borderRadius: 6,
    alignItems: 'center', justifyContent: 'center' },
  graph: { flexDirection: 'row', gap: 6, minWidth: 0 },
  dayLabels: { width: 30 },
  yearLabel: { height: 20, fontSize: 10, fontWeight: '800', textAlign: 'center', fontVariant: ['tabular-nums'] },
  axis: { height: CELL, lineHeight: CELL, fontSize: 9, textAlign: 'center' },
  graphScroll: { flex: 1, minWidth: 0 },
  graphScrollBody: { paddingBottom: 7 },
  monthLabels: { height: 20 },
  monthLabel: { position: 'absolute', top: 0, width: 34, fontSize: 10, fontWeight: '600' },
  columns: { flexDirection: 'row' },
  column: { width: COLUMN },
  week: { gap: GAP },
  cell: { width: CELL, height: CELL, borderRadius: 3 },
});
