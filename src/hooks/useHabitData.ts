import { useCallback, useMemo, useState } from 'react';
import { getHabitOrder, getHabitSort, getPrimaryHabitId, getPracticeDateChangesUsed, listAllRecords, listHabits, listPracticeEntries,
  setHabitOrder, setHabitSort, setPrimaryHabitId } from '../data/database';
import { isArchived, type DayRecord, type Habit } from '../domain/challenge';
import { applyPracticeDays, comparePracticeNewest, practiceEntryOrdinals, type HabitPractice, type PracticeChange } from '../domain/habitPractice';
import type { HabitList, HabitSort } from '../domain/habitSort';

export function useHabitData() {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [practice, setPractice] = useState<{ records: Record<number, DayRecord[]>; entries: HabitPractice[]; dateChangesUsed: number }>({
    records: {}, entries: [], dateChangesUsed: 0,
  });
  const { records, entries, dateChangesUsed } = practice;
  const entryOrdinals = useMemo(() => practiceEntryOrdinals(entries), [entries]);
  const entriesByHabit = useMemo(() => {
    const result = new Map<number, HabitPractice[]>();
    for (const entry of entries) {
      const list = result.get(entry.habitId);
      if (list) list.push(entry);
      else result.set(entry.habitId, [entry]);
    }
    return result;
  }, [entries]);
  const [order, setOrder] = useState<number[]>([]);
  const [savedPrimary, setSavedPrimary] = useState<number | null>(null);
  const [sorts, setSorts] = useState<Record<HabitList, HabitSort>>({ home: 'manual', stats: 'manual', archive: 'manual' });

  const sorted = useMemo(() => {
    const rank = new Map(order.map((id, index) => [id, index]));
    return [...habits].sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity) || a.id - b.id);
  }, [habits, order]);
  const active = useMemo(() => sorted.filter(habit => !isArchived(habit)), [sorted]);
  const archived = useMemo(() => sorted.filter(isArchived), [sorted]);
  const primaryId = active.find(habit => habit.id === savedPrimary)?.id ?? active[0]?.id ?? null;
  const activeOrdered = useMemo(() => [...active].sort((a, b) => Number(b.id === primaryId) - Number(a.id === primaryId)), [active, primaryId]);

  const load = useCallback(async () => {
    const [next, days, ids, primary, logs, used, home, stats, archive] = await Promise.all([
      listHabits(), listAllRecords(), getHabitOrder(), getPrimaryHabitId(), listPracticeEntries(), getPracticeDateChangesUsed(),
      getHabitSort('home'), getHabitSort('stats'), getHabitSort('archive'),
    ]);
    setHabits(next);
    setPractice({ records: days, entries: logs.sort(comparePracticeNewest), dateChangesUsed: used });
    setOrder(ids);
    setSavedPrimary(primary);
    setSorts({ home, stats, archive });
  }, []);

  function updateHabit(id: number, patch: Partial<Habit>) {
    setHabits(current => current.map(habit => habit.id === id ? { ...habit, ...patch } : habit));
  }

  function updatePractice({ habitId, days, entry, removedId, dateChangesUsed: used }: PracticeChange) {
    setPractice(current => {
      let nextEntries = current.entries;
      if (entry) nextEntries = [...nextEntries.filter(item => item.id !== entry.id), entry].sort(comparePracticeNewest);
      else if (removedId !== undefined) nextEntries = nextEntries.filter(item => item.id !== removedId);
      return {
        records: days.length ? { ...current.records, [habitId]: applyPracticeDays(current.records[habitId] ?? [], days) } : current.records,
        entries: nextEntries,
        dateChangesUsed: used ?? current.dateChangesUsed,
      };
    });
  }

  function removeHabit(id: number) {
    setHabits(current => current.filter(habit => habit.id !== id));
    setPractice(current => {
      const next = { ...current.records };
      delete next[id];
      return { ...current, records: next, entries: current.entries.filter(entry => entry.habitId !== id) };
    });
  }

  async function makePrimary(id: number) {
    await setPrimaryHabitId(id);
    setSavedPrimary(id);
  }

  async function changeSort(list: HabitList, sort: HabitSort) {
    await setHabitSort(list, sort);
    setSorts(current => ({ ...current, [list]: sort }));
  }

  async function move(id: number, step: number) {
    const index = activeOrdered.findIndex(habit => habit.id === id);
    const target = index + step;
    if (index < 1 || target < 1 || target >= activeOrdered.length) return;
    const ids = activeOrdered.map(habit => habit.id);
    const [idToMove] = ids.splice(index, 1);
    ids.splice(target, 0, idToMove);
    const next = [...ids, ...archived.map(habit => habit.id)];
    await setHabitOrder(next);
    setOrder(next);
  }

  return { habits: sorted, active: activeOrdered, archived, records, entries, entriesByHabit, entryOrdinals, dateChangesUsed,
    primaryId, sorts, load, updateHabit, updatePractice, removeHabit, makePrimary, changeSort, move };
}
