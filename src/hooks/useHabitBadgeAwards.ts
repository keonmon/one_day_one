import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getSeenHabitBadges, setSeenHabitBadges } from '../data/database';
import { habitStats, type DayRecord, type Habit } from '../domain/challenge';
import { earnedHabitBadges, type HabitBadge, type SeenHabitBadges } from '../domain/habitBadges';

type HabitBadgeAward = { habit: Habit; badges: HabitBadge[] };

export function useHabitBadgeAwards(habits: Habit[], records: Record<number, DayRecord[]>, today: string, ready: boolean) {
  const [seen, setSeen] = useState<SeenHabitBadges>();
  const lastSaved = useRef<SeenHabitBadges>(undefined);
  const loadBadgeHistory = useCallback(async () => {
    const stored = await getSeenHabitBadges().catch(error => {
      console.warn('[Habit badges] 획득 안내 기록을 읽지 못했어요.', error);
      return undefined;
    });
    // An initialization retry must not replace an in-memory acknowledgement.
    setSeen(current => current ?? stored ?? {});
    lastSaved.current = stored;
  }, []);

  const earned = useMemo(() => ready ? habits.map(habit => ({
    habit,
    badges: earnedHabitBadges(habitStats(habit, records[habit.id] ?? [], today)),
  })) : undefined, [habits, ready, records, today]);

  useEffect(() => {
    if (!earned || !seen) return;
    const missingHabit = earned.some(({ habit }) => seen[habit.id] === undefined);
    if (!missingHabit && Object.keys(seen).length === earned.length) return;
    // Treat existing and imported badges as already known when first loading a habit.
    setSeen(current => Object.fromEntries(earned.map(({ habit, badges }) => [
      habit.id, current?.[habit.id] ?? badges.map(badge => badge.id),
    ])));
  }, [earned, seen]);

  useEffect(() => {
    if (!ready || !seen || seen === lastSaved.current) return;
    lastSaved.current = seen;
    void setSeenHabitBadges(seen).catch(error => {
      if (lastSaved.current === seen) lastSaved.current = undefined;
      console.warn('[Habit badges] 획득 안내 기록을 저장하지 못했어요.', error);
    });
  }, [ready, seen, today]);

  const nextAward = useMemo(() => {
    if (!earned || !seen) return;
    for (const { habit, badges } of earned) {
      const known = seen[habit.id];
      if (known === undefined) continue;
      const fresh = badges.filter(badge => !known.includes(badge.id));
      if (fresh.length) return { habit, badges: fresh };
    }
  }, [earned, seen]);

  function acknowledgeAward({ habit, badges }: HabitBadgeAward) {
    setSeen(current => ({
      ...current,
      [habit.id]: [...new Set([...(current?.[habit.id] ?? []), ...badges.map(badge => badge.id)])],
    }));
  }

  return { loadBadgeHistory, nextAward, acknowledgeAward };
}
