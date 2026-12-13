import { useCallback, useMemo, useState } from 'react';
import { getHabitOrder, getPrimaryHabitId, listAllRecords, listHabits, setHabitOrder, setPrimaryHabitId } from '../data/database';
import { isArchived, type DayRecord, type Habit } from '../domain/challenge';

export function useHabitData() {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [records, setRecords] = useState<Record<number, DayRecord[]>>({});
  const [order, setOrder] = useState<number[]>([]);
  const [savedPrimary, setSavedPrimary] = useState<number | null>(null);

  const sorted = useMemo(() => {
    const rank = new Map(order.map((id, index) => [id, index]));
    return [...habits].sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity) || a.id - b.id);
  }, [habits, order]);
  const active = useMemo(() => sorted.filter(habit => !isArchived(habit)), [sorted]);
  const archived = useMemo(() => sorted.filter(isArchived), [sorted]);
  const primaryId = active.find(habit => habit.id === savedPrimary)?.id ?? active[0]?.id ?? null;
  const activeOrdered = useMemo(() => [...active].sort((a, b) => Number(b.id === primaryId) - Number(a.id === primaryId)), [active, primaryId]);

  const load = useCallback(async () => {
    const [next, days, ids, primary] = await Promise.all([listHabits(), listAllRecords(), getHabitOrder(), getPrimaryHabitId()]);
    setHabits(next);
    setRecords(days);
    setOrder(ids);
    setSavedPrimary(primary);
  }, []);

  function updateHabit(id: number, patch: Partial<Habit>) {
    setHabits(current => current.map(habit => habit.id === id ? { ...habit, ...patch } : habit));
  }

  function updateRecord(id: number, date: string, count: number) {
    setRecords(current => {
      const next = (current[id] ?? []).filter(record => record.date !== date);
      if (count > 0) next.push({ date, count });
      return { ...current, [id]: next };
    });
  }

  function removeHabit(id: number) {
    setHabits(current => current.filter(habit => habit.id !== id));
    setRecords(current => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  }

  async function makePrimary(id: number) {
    await setPrimaryHabitId(id);
    setSavedPrimary(id);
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

  return { habits: sorted, active: activeOrdered, archived, records, primaryId, load, updateHabit, updateRecord, removeHabit, makePrimary, move };
}
