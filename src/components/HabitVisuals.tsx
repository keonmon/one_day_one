import { t, formatShortMonth, formatWeekday } from '../i18n';
import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import {
  addDays, dayNumber, DEFAULT_HABIT_COLOR, HABIT_COLORS, isPausedOn, mondayIndex, type DayRecord, type Habit, type HabitColor,
} from '../domain/challenge';
import { Icon } from './Icon';
import { ActionPressable, styles, type Palette } from './ui';

export const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'];
const CELL = 12;
const GAP = 3;
const WEEKS_PER_PAGE = 13;
const INITIAL_PAGES = 4;
const MINIMUM_HISTORY_WEEKS = 52;

const FALLBACK_HABIT_COLOR = HABIT_COLORS.find(option => option.id === DEFAULT_HABIT_COLOR) ?? HABIT_COLORS[0];

export function habitAccent(isDark: boolean, colorId: HabitColor) {
  const color = HABIT_COLORS.find(option => option.id === colorId) ?? FALLBACK_HABIT_COLOR;
  return isDark ? color.dark : color.light;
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

export function practiceShade(surface: string, accent: string, count: number) {
  return blend(surface, accent, [0.5, 0.65, 0.81, 1][Math.min(count, 4) - 1]);
}

export function emptyDayColor(isDark: boolean) { return isDark ? '#35363A' : '#E9E9E7'; }
export function graphZeroDayColor(isDark: boolean) { return isDark ? '#3E4046' : '#DFE0DE'; }
export function outOfScopeDayColor(isDark: boolean) { return isDark ? '#292A2E' : '#F4F4F3'; }

export function dayTextColor(background: string) {
  const rgb = Number.parseInt(background.slice(1), 16);
  const [r, g, b] = [16, 8, 0].map(shift => {
    const value = ((rgb >> shift) & 255) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return r * 0.2126 + g * 0.7152 + b * 0.0722 >= 0.179 ? '#1a1618' : '#ffffff';
}


export function HabitArchiveBadge({ c, iconOnly = false }: { c: Palette; iconOnly?: boolean }) {
  return <View accessible={iconOnly} accessibilityLabel={iconOnly ? t('보관 중') : undefined}
    style={[styles.row, s.archiveBadge, { backgroundColor: c.accentSoft }]}>
    <Icon name="archive" color={c.accent} size={14} />
    {!iconOnly && <Text style={[styles.caption, { color: c.accent, fontWeight: '700' }]}>{t('보관 중')}</Text>}
  </View>;
}

export function ColorPicker({ c, isDark, value, onChange, disabled }: {
  c: Palette; isDark: boolean; value: HabitColor; onChange: (color: HabitColor) => void; disabled?: boolean;
}) {
  const [width, setWidth] = useState(0);
  const { fontScale } = useWindowDimensions();
  const minimumWidth = Math.ceil(64 * Math.max(fontScale, 1));
  const columns = Math.max(1, Math.floor((width + 8) / (minimumWidth + 8)));
  const tileWidth = width > 0 ? Math.floor((width - (columns - 1) * 8) / columns) : minimumWidth;

  return <View style={[styles.wrap, s.colorGrid]} onLayout={event => setWidth(event.nativeEvent.layout.width)}
    accessibilityRole="radiogroup" accessibilityLabel={t('습관 색상')}>
    {HABIT_COLORS.map(color => {
      const selected = color.id === value;
      const accent = isDark ? color.dark : color.light;
      return <ActionPressable key={color.id} accessibilityRole="radio" accessibilityLabel={t(color.label)}
        accessibilityState={{ checked: selected, disabled }} aria-checked={selected} disabled={disabled}
        onPress={() => onChange(color.id)} style={[s.colorChoice, { width: tileWidth, borderColor: selected ? c.accent : c.line,
          backgroundColor: selected ? c.accentSoft : c.surface }]}>
        <View style={s.sample} aria-hidden>
          {[0, 1, 3, 2, 4, 1].map((count, index) => <View key={index} style={[s.sampleCell, {
            backgroundColor: count ? practiceShade(c.surface, accent, count) : graphZeroDayColor(isDark),
          }]} />)}
        </View>
        {selected && <View style={[s.sampleCheck, { backgroundColor: c.accent }]}>
          <Icon name="check" color={c.onAccent} size={9} />
        </View>}
        <Text style={[styles.caption, s.colorLabel, { color: c.ink }]}>{t(color.label)}</Text>
      </ActionPressable>;
    })}
  </View>;
}

export const HabitHistoryGraph = React.memo(function HabitHistoryGraph({ c, isDark, habit, records, today, onOpen, onLongPress }: {
  c: Palette; isDark: boolean; habit: Habit; records: DayRecord[]; today: string; onOpen: (date: string) => void; onLongPress?: () => void;
}) {
  const accent = habitAccent(isDark, habit.color);
  const [loadedPages, setLoadedPages] = useState(INITIAL_PAGES);
  const [width, setWidth] = useState(0);
  const [scrollOffset, setScrollOffset] = useState(0);
  const { fontScale } = useWindowDimensions();
  const graphScale = Math.max(fontScale, 1);
  const cellSize = Math.ceil(CELL * graphScale);
  const cellGap = Math.round(GAP * graphScale);
  const columnWidth = cellSize + cellGap;
  const pageWidth = WEEKS_PER_PAGE * columnWidth;
  const monthLabelWidth = Math.ceil(36 * graphScale);
  const headerHeight = Math.ceil(20 * graphScale);
  const dayLabelWidth = Math.ceil(32 * graphScale);
  const cellStyle = { width: cellSize, height: cellSize, borderRadius: 3 };
  const weekStyle = { gap: cellGap };

  useEffect(() => { setScrollOffset(0); }, [columnWidth]);
  const latestWeek = addDays(today, -mondayIndex(today));
  const startWeek = addDays(habit.startDate, -mondayIndex(habit.startDate));
  const recentBoundary = addDays(latestWeek, -(MINIMUM_HISTORY_WEEKS - 1) * 7);
  const firstWeek = startWeek < recentBoundary ? startWeek : recentBoundary;
  const totalWeeks = (dayNumber(firstWeek, latestWeek) - 1) / 7 + 1;
  const pageCount = Math.ceil(totalWeeks / WEEKS_PER_PAGE);
  const loadedCount = Math.min(loadedPages, pageCount);
  const pages = useMemo(() => Array.from({ length: loadedCount }, (_, index) => index), [loadedCount]);
  const counts = useMemo(() => new Map(records.map(record => [record.date, record.count])), [records]);

  const loadedWeeks = Math.min(totalWeeks, loadedCount * WEEKS_PER_PAGE);
  const offset = Math.max(0, Math.min(scrollOffset, loadedWeeks * columnWidth - width));
  const weekAtCenter = Math.min(loadedWeeks - 1, Math.floor((offset + width / 2) / columnWidth));
  const dateAtCenter = addDays(latestWeek, 6 - weekAtCenter * 7);
  const visibleYear = (dateAtCenter > today ? today : dateAtCenter).slice(0, 4);
  const monthLabels: { month: string; left: number }[] = [];
  if (width >= monthLabelWidth) {
    const oldestVisible = Math.min(loadedWeeks - 1, Math.ceil((offset + width) / columnWidth) - 1);
    let nextLabelLeft = width;
    for (let week = Math.floor(offset / columnWidth); week <= oldestVisible; week++) {
      const monday = addDays(latestWeek, -week * 7);
      const sunday = addDays(monday, 6);
      const month = (sunday > today ? today : sunday).slice(0, 7);
      if (`${month}-01` < monday && week !== oldestVisible) continue;
      const left = Math.max(0, Math.min(width - monthLabelWidth, width + offset - (week + 1) * columnWidth));
      // Reserve room for the entire label inside the viewport. Keep the newer label when two are close.
      if (left + monthLabelWidth > nextLabelLeft) continue;
      monthLabels.push({ month, left });
      nextLabelLeft = left;
    }
  }

  return <View style={s.graph}>
    <View style={{ width: dayLabelWidth }}>
      <Text testID="habit-graph-year" accessibilityLabel={t('{0}년 기록', visibleYear)} style={[s.yearLabel, { color: c.ink, height: headerHeight }]}>{visibleYear}</Text>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={weekStyle}>
        {WEEKDAYS.map((day, index) => <Text key={day} style={[s.axis, { height: cellSize, color: c.muted }]}>{formatWeekday(index)}</Text>)}
      </View>
    </View>
    <View style={s.graphScroll} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      <View style={{ height: headerHeight }}>
        {monthLabels.map(({ month, left }) => <Text key={month} testID="habit-graph-month"
          style={[s.monthLabel, { left, width: monthLabelWidth, color: c.muted }]}>{formatShortMonth(Number(month.slice(5, 7)))}</Text>)}
      </View>
      <FlatList key={columnWidth} testID="habit-history-scroll" horizontal inverted nestedScrollEnabled showsHorizontalScrollIndicator
        data={pages} keyExtractor={String} initialNumToRender={INITIAL_PAGES} windowSize={5} removeClippedSubviews={false}
        onEndReachedThreshold={0.65} onEndReached={() => setLoadedPages(current => Math.min(pageCount, current + INITIAL_PAGES))}
        getItemLayout={(_, index) => ({ index, length: Math.min(WEEKS_PER_PAGE, totalWeeks - index * WEEKS_PER_PAGE) * columnWidth, offset: index * pageWidth })}
        onScroll={event => setScrollOffset(event.nativeEvent.contentOffset.x)}
        scrollEventThrottle={32} contentContainerStyle={s.graphScrollBody}
        renderItem={({ item: page }) => {
          const newest = page * WEEKS_PER_PAGE;
          const weeks = Math.min(WEEKS_PER_PAGE, totalWeeks - newest);
          const end = addDays(latestWeek, 6 - newest * 7);
          const firstDate = habit.startDate < today ? habit.startDate : today;
          return <Pressable testID="habit-history-page" onPress={() => onOpen(end > today ? today : end < firstDate ? firstDate : end)}
            onLongPress={onLongPress} accessible={false} tabIndex={-1} style={s.columns}>
            {Array.from({ length: weeks }, (_, index) => {
              const monday = addDays(latestWeek, -(newest + weeks - 1 - index) * 7);
              const dates = WEEKDAYS.map((_, day) => addDays(monday, day));
              return <View key={monday} style={{ width: columnWidth }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <View style={weekStyle}>{dates.map(date => {
                  const count = counts.get(date);
                  if (date > today) return <View key={date} style={cellStyle} />;
                  const outOfScope = date < habit.startDate || (!count && isPausedOn(habit, date));
                  return <View key={date} style={[cellStyle, {
                    backgroundColor: outOfScope ? outOfScopeDayColor(isDark)
                      : count ? practiceShade(c.surface, accent, count) : graphZeroDayColor(isDark),
                  }]} />;
                })}</View>
              </View>;
            })}
          </Pressable>;
        }} />
    </View>
  </View>;
});

const s = StyleSheet.create({
  archiveBadge: { alignSelf: 'center', flexShrink: 0, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, gap: 4 },
  colorGrid: { alignItems: 'stretch' },
  colorLabel: { textAlign: 'center' },
  colorChoice: { minWidth: 0, minHeight: 58, padding: 4, alignItems: 'center', justifyContent: 'center',
    gap: 4, borderRadius: 10, borderWidth: 1 },
  sample: { width: 28, flexDirection: 'row', flexWrap: 'wrap', gap: 2 },
  sampleCell: { width: 8, height: 8, borderRadius: 2 },
  sampleCheck: { position: 'absolute', top: 2, right: 2, width: 12, height: 12, borderRadius: 6,
    alignItems: 'center', justifyContent: 'center' },
  graph: { flexDirection: 'row', gap: 6, minWidth: 0 },
  yearLabel: { fontSize: 11, lineHeight: 16, includeFontPadding: false, fontWeight: '800', textAlign: 'center', fontVariant: ['tabular-nums'] },
  axis: { lineHeight: CELL, fontSize: 10, includeFontPadding: false, textAlign: 'center', textAlignVertical: 'center' },
  graphScroll: { flex: 1, minWidth: 0 },
  graphScrollBody: { paddingBottom: 7 },
  monthLabel: { position: 'absolute', top: 0, fontSize: 11, lineHeight: 16, includeFontPadding: false, fontWeight: '600' },
  columns: { flexDirection: 'row' },
});
