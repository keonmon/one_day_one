import type { DayRecord, Habit } from './challenge';

export const HABIT_SORT_LABELS = {
  manual: '기본 순서',
  name: '이름순',
  started: '최근 시작순',
  practiced: '최근 실천순',
  times: '실천 횟수순',
  rate: '실천율순',
  archived: '최근 보관순',
} as const;

export type HabitSort = keyof typeof HABIT_SORT_LABELS;
export type HabitList = 'home' | 'stats' | 'archive';

export const HABIT_LIST_SORTS: Record<HabitList, readonly HabitSort[]> = {
  home: ['manual', 'name', 'started', 'practiced', 'times'],
  stats: ['manual', 'name', 'started', 'practiced', 'times', 'rate'],
  archive: ['manual', 'archived', 'name', 'started', 'practiced', 'times'],
};

export function parseHabitSort(list: HabitList, value: string | undefined): HabitSort {
  return HABIT_LIST_SORTS[list].find(option => option === value) ?? 'manual';
}

const habitNames = new Intl.Collator('ko', { numeric: true, sensitivity: 'base' });

export function sortHabitRows<Row extends { habit: Habit; days: DayRecord[]; stats: { times: number; rate: number | null } }>(
  rows: Row[], sort: HabitSort, today: string,
): Row[] {
  switch (sort) {
    case 'manual': return rows;
    case 'name': return [...rows].sort((a, b) => habitNames.compare(a.habit.title, b.habit.title));
    case 'started': return [...rows].sort((a, b) => b.habit.startDate.localeCompare(a.habit.startDate) || b.habit.id - a.habit.id);
    case 'times': return [...rows].sort((a, b) => b.stats.times - a.stats.times);
    case 'rate': return [...rows].sort((a, b) => (b.stats.rate ?? -1) - (a.stats.rate ?? -1));
    case 'archived': return [...rows].sort((a, b) => (b.habit.archivePeriods.at(-1)?.startDate ?? '')
      .localeCompare(a.habit.archivePeriods.at(-1)?.startDate ?? ''));
    case 'practiced': return rows.map(row => ({ row, last: row.days.reduce((latest, record) =>
      record.count > 0 && record.date >= row.habit.startDate && record.date <= today && record.date > latest ? record.date : latest, '') }))
      .sort((a, b) => b.last.localeCompare(a.last)).map(({ row }) => row);
  }
}
