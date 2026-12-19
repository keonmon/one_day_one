import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { HABIT_SORT_OPTIONS, nextHabitSort, type HabitList, type HabitSort } from '../domain/habitSort';
import { CONTROL_HEIGHT, styles, type Palette } from './ui';

function spokenSortLabel(sort: HabitSort) {
  const { label, direction } = HABIT_SORT_OPTIONS[sort];
  return direction ? `${label} ${direction === 'asc' ? '오름차순' : '내림차순'}` : label;
}

export function HabitSortControl({ c, list, value, onChange }: {
  c: Palette; list: HabitList; value: HabitSort; onChange: (sort: HabitSort) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const saving = useRef(false);
  const next = nextHabitSort(list, value);
  const { label, direction } = HABIT_SORT_OPTIONS[value];
  const arrow = direction === 'asc' ? '↑ ' : direction === 'desc' ? '↓ ' : '';

  async function advance() {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      await onChange(next);
    } catch {
      setError('정렬 설정을 저장하지 못했어요. 다시 시도해 주세요.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={`습관 정렬, ${spokenSortLabel(value)}`}
      accessibilityHint={`다음 정렬은 ${spokenSortLabel(next)}이에요.`} accessibilityState={{ disabled: busy }}
      disabled={busy} style={s.trigger} onPress={() => void advance()}>
      {({ pressed }) => <Text style={[styles.caption, s.triggerLabel, { color: c.accent, opacity: pressed ? 0.65 : 1 }]}>
        {`정렬 · ${arrow}${label}`}
      </Text>}
    </Pressable>
    {!!error && <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: c.danger }]}>{error}</Text>}
  </>;
}

const s = StyleSheet.create({
  trigger: { alignSelf: 'flex-start', justifyContent: 'center', minHeight: CONTROL_HEIGHT.auxiliary },
  triggerLabel: { fontWeight: '700' },
});
