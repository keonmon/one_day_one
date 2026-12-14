export const HABIT_BADGES = [
  { id: 'first-step', days: 1, basis: 'practiced' },
  { id: 'days-2', days: 2, basis: 'activeDays' },
  { id: 'days-7', days: 7, basis: 'activeDays' },
  { id: 'practice-10', days: 10, basis: 'practiced' },
  { id: 'days-30', days: 30, basis: 'activeDays' },
  { id: 'days-60', days: 60, basis: 'activeDays' },
  { id: 'days-90', days: 90, basis: 'activeDays' },
  { id: 'days-100', days: 100, basis: 'activeDays' },
  { id: 'days-200', days: 200, basis: 'activeDays' },
  { id: 'days-300', days: 300, basis: 'activeDays' },
  { id: 'days-365', days: 365, basis: 'activeDays' },
] as const;

export type HabitBadge = typeof HABIT_BADGES[number];
export type BadgeStats = { activeDays: number; practiced: number };

export function earnedHabitBadges(stats: BadgeStats) {
  return HABIT_BADGES.filter(badge => stats[badge.basis] >= badge.days);
}
