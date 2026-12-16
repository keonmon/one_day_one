import type { DayRecord, Habit } from './challenge';

export const HABIT_SORT_OPTIONS = {
  manual: { label: '기본 순서', direction: undefined },
  'started-asc': { label: '시작일', direction: 'asc' },
  started: { label: '시작일', direction: 'desc' },
  name: { label: '이름', direction: 'asc' },
  'name-desc': { label: '이름', direction: 'desc' },
  'rate-asc': { label: '실천율', direction: 'asc' },
  rate: { label: '실천율', direction: 'desc' },
  practiced: { label: '최근 실천순', direction: undefined },
  times: { label: '실천 횟수순', direction: undefined },
  archived: { label: '최근 보관순', direction: undefined },
} as const;

export type HabitSort = keyof typeof HABIT_SORT_OPTIONS;
export type HabitList = 'home' | 'stats' | 'archive';

const STANDARD_SORTS: readonly HabitSort[] = ['manual', 'started-asc', 'started', 'name', 'name-desc', 'rate-asc', 'rate', 'practiced', 'times'];
const HABIT_LIST_SORTS: Record<HabitList, readonly HabitSort[]> = {
  home: STANDARD_SORTS,
  stats: STANDARD_SORTS,
  archive: [...STANDARD_SORTS, 'archived'],
};

export function parseHabitSort(list: HabitList, value: string | undefined): HabitSort {
  return HABIT_LIST_SORTS[list].find(option => option === value) ?? 'manual';
}

export function nextHabitSort(list: HabitList, sort: HabitSort): HabitSort {
  const options = HABIT_LIST_SORTS[list];
  return options[(options.indexOf(sort) + 1) % options.length];
}

const habitNames = new Intl.Collator('ko', { numeric: true, sensitivity: 'base' });
type SortRow = { habit: Habit; days: DayRecord[]; stats: { times: number; rate: number | null; days: number; practiced: number } };

function recentPracticeDate({ habit, days }: SortRow, today: string) {
  return days.reduce((latest, record) =>
    record.count > 0 && record.date >= habit.startDate && record.date <= today && record.date > latest ? record.date : latest, '');
}

export function habitSortDetail(row: SortRow, sort: HabitSort, position: number, today: string) {
  switch (sort) {
    case 'manual': case 'name': case 'name-desc': return `목록 ${position}번째`;
    case 'started-asc': case 'started': return `시작일 · ${row.habit.startDate}`;
    case 'rate-asc': case 'rate': return row.stats.rate === null ? '실천율 · 집계 전' : `실천율 · ${row.stats.rate}%`;
    case 'practiced': return `최근 실천 · ${recentPracticeDate(row, today) || '기록 없음'}`;
    case 'times': return `실천 횟수 · ${row.stats.times}회`;
    case 'archived': return `보관일 · ${row.habit.archivePeriods.at(-1)?.startDate ?? '기록 없음'}`;
  }
}

export function sortHabitRows<Row extends SortRow>(rows: Row[], sort: HabitSort, today: string): Row[] {
  switch (sort) {
    case 'manual': return rows;
    case 'name': case 'name-desc': return [...rows].sort((a, b) =>
      (sort === 'name' ? 1 : -1) * habitNames.compare(a.habit.title, b.habit.title));
    case 'started-asc': return [...rows].sort((a, b) => a.habit.startDate.localeCompare(b.habit.startDate) || a.habit.id - b.habit.id);
    case 'started': return [...rows].sort((a, b) => b.habit.startDate.localeCompare(a.habit.startDate) || b.habit.id - a.habit.id);
    case 'times': return [...rows].sort((a, b) => b.stats.times - a.stats.times);
    case 'rate-asc': case 'rate': return [...rows].sort((a, b) => {
      if (!a.stats.days || !b.stats.days) return Number(!a.stats.days) - Number(!b.stats.days);
      const difference = a.stats.practiced * b.stats.days - b.stats.practiced * a.stats.days;
      return sort === 'rate-asc' ? difference : -difference;
    });
    case 'archived': return [...rows].sort((a, b) => (b.habit.archivePeriods.at(-1)?.startDate ?? '')
      .localeCompare(a.habit.archivePeriods.at(-1)?.startDate ?? ''));
    case 'practiced': return rows.map(row => ({ row, last: recentPracticeDate(row, today) }))
      .sort((a, b) => b.last.localeCompare(a.last)).map(({ row }) => row);
  }
}
