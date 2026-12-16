import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { HABIT_LIST_SORTS, HABIT_SORT_LABELS, type HabitList, type HabitSort } from '../domain/habitSort';
import { DismissibleDialog } from './DismissibleDialog';
import { Button, styles, type Palette } from './ui';

export function HabitSortControl({ c, list, value, onChange, onEditOrder }: {
  c: Palette; list: HabitList; value: HabitSort; onChange: (sort: HabitSort) => Promise<void>; onEditOrder?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const saving = useRef(false);
  const close = () => { if (!saving.current) setOpen(false); };

  async function apply(sort: HabitSort, afterSave?: () => void) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      if (sort !== value) await onChange(sort);
      setOpen(false);
      afterSave?.();
    } catch {
      setError('정렬 설정을 저장하지 못했어요. 다시 시도해 주세요.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={`습관 정렬, ${HABIT_SORT_LABELS[value]}`}
      accessibilityState={{ expanded: open }} aria-expanded={open} style={s.trigger} hitSlop={{ top: 6, bottom: 6 }}
      onPress={() => { setError(''); setOpen(true); }}>
      {({ pressed }) => <Text style={[styles.caption, s.triggerLabel, { color: c.accent, opacity: pressed ? 0.65 : 1 }]}>
        정렬 · {HABIT_SORT_LABELS[value]}
      </Text>}
    </Pressable>
    {open && <DismissibleDialog c={c} onClose={close} busy={busy}>
      <View style={styles.row}>
        <Text accessibilityRole="header" style={[styles.section, { flex: 1, color: c.ink }]}>습관 정렬</Text>
        <Button c={c} label="" icon="close" accessibilityLabel="정렬 닫기" disabled={busy} onPress={close} />
      </View>
      {list === 'home' && <Text style={[styles.caption, { color: c.muted }]}>목록에 보이는 대표 습관은 맨 위에 고정돼요.</Text>}
      {list === 'stats' && <Text style={[styles.caption, { color: c.muted }]}>실천 횟수와 실천율은 선택한 기간을 기준으로 정렬해요.</Text>}
      {HABIT_LIST_SORTS[list].map(sort => <Button key={sort} c={c} label={HABIT_SORT_LABELS[sort]}
        tone="outline" pressed={sort === value} disabled={busy} onPress={() => void apply(sort)} />)}
      {onEditOrder && <Button c={c} label="순서 직접 바꾸기" icon="grip" disabled={busy}
        onPress={() => void apply('manual', onEditOrder)} />}
      {!!error && <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: c.danger }]}>{error}</Text>}
    </DismissibleDialog>}
  </>;
}

const s = StyleSheet.create({
  trigger: { alignSelf: 'flex-start', justifyContent: 'center', minHeight: 32 },
  triggerLabel: { fontWeight: '700' },
});
