export const HABIT_COLORS = [
  { id: 'amber', label: '호박', family: '주황·빨강', light: '#855300', dark: '#FFC354' },
  { id: 'clay', label: '테라코타', family: '주황·빨강', light: '#753E25', dark: '#C68D6D' },
  { id: 'coral', label: '산호', family: '주황·빨강', light: '#AA410B', dark: '#FF996F' },
  { id: 'rose', label: '장미', family: '주황·빨강', light: '#AC2942', dark: '#FF8096' },
  { id: 'olive', label: '올리브', family: '초록·청록', light: '#626619', dark: '#C9CB52' },
  { id: 'leaf', label: '잎사귀', family: '초록·청록', light: '#26723B', dark: '#7DDA89' },
  { id: 'pine', label: '소나무', family: '초록·청록', light: '#145040', dark: '#70AD91' },
  { id: 'mint', label: '민트', family: '초록·청록', light: '#00756C', dark: '#64E3D0' },
  { id: 'sky', label: '하늘', family: '파랑·회청', light: '#076E8D', dark: '#76DAF7' },
  { id: 'ocean', label: '바다', family: '파랑·회청', light: '#165CB2', dark: '#83B6FF' },
  { id: 'navy', label: '남색', family: '파랑·회청', light: '#354382', dark: '#979FFC' },
  { id: 'slate', label: '회청색', family: '파랑·회청', light: '#52646D', dark: '#A1B3BF' },
  { id: 'iris', label: '아이리스', family: '보라·분홍', light: '#5834B9', dark: '#AF92FB' },
  { id: 'lavender', label: '보라', family: '보라·분홍', light: '#7A449B', dark: '#D1A2F1' },
  { id: 'plum', label: '자두', family: '보라·분홍', light: '#70315D', dark: '#BE86AE' },
  { id: 'berry', label: '베리', family: '보라·분홍', light: '#A72E78', dark: '#F590D0' },
] as const;

export type HabitColor = typeof HABIT_COLORS[number]['id'];
export const DEFAULT_HABIT_COLOR: HabitColor = 'leaf';
export const MAX_DAILY_COUNT = 1_000_000;
export const MILESTONES = [30, 60, 90] as const;
export type ArchivePeriod = { startDate: string; endDate?: string };
export type Habit = {
  id: number;
  title: string;
  category: string;
  startDate: string;
  color: HabitColor;
  archivePeriods: ArchivePeriod[];
  reminderEnabled: boolean;
  reminderTime: string;
  importedOn?: string;
};
export type DayRecord = { date: string; count: number };

export function isHabitColor(value: unknown): value is HabitColor {
  return HABIT_COLORS.some(color => color.id === value);
}

export function localDateKey(date = new Date()) {
  return `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function isDateKey(input: unknown): input is string {
  if (typeof input !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(input)) return false;
  const date = new Date(input + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === input;
}

const DAY_MS = 86_400_000;
const toTimestamp = (key: string) => Date.parse(`${key}T00:00:00Z`);
export const addDays = (key: string, days: number) => new Date(toTimestamp(key) + days * DAY_MS).toISOString().slice(0, 10);
export const dayNumber = (start: string, end: string) => (toTimestamp(end) - toTimestamp(start)) / DAY_MS + 1;
export const mondayIndex = (date: string) => (new Date(toTimestamp(date)).getUTCDay() + 6) % 7;
export function isArchived(habit: Habit) {
  const last = habit.archivePeriods.at(-1);
  return Boolean(last && !last.endDate);
}

type HabitDates = Pick<Habit, 'startDate' | 'archivePeriods'>;

export function isPausedOn(habit: HabitDates, date: string) {
  const periods = habit.archivePeriods;
  let left = 0;
  let right = periods.length;
  while (left < right) {
    const middle = Math.floor((left + right) / 2);
    if (periods[middle].startDate <= date) left = middle + 1;
    else right = middle;
  }
  const period = periods[left - 1];
  return Boolean(period && (!period.endDate || date < period.endDate));
}

export function canRecordToday(habit: HabitDates, today: string) {
  const last = habit.archivePeriods.at(-1);
  return habit.startDate <= today && (!last || Boolean(last.endDate && last.endDate <= today));
}

export function nextArchivePeriods(habit: HabitDates, archived: boolean, date: string) {
  const periods = habit.archivePeriods;
  const last = periods.at(-1);
  if (archived) {
    if (last && !last.endDate) return periods;
    const earliest = last?.endDate ?? habit.startDate;
    return [...periods, { startDate: date < earliest ? earliest : date }];
  }
  if (!last || last.endDate) return periods;
  return [...periods.slice(0, -1), { ...last, endDate: date < last.startDate ? last.startDate : date }];
}

export function legacyArchivePeriods(startDate: string, targetDays: unknown, status: unknown, today = localDateKey()): ArchivePeriod[] {
  if (status !== 'completed') return [];
  if (startDate >= today) return [{ startDate }];
  const dayAfterGoal = addDays(startDate, targetDays === 60 || targetDays === 90 ? targetDays : 30);
  return [{ startDate: dayAfterGoal < today ? dayAfterGoal : today }];
}

export function isRecordCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= MAX_DAILY_COUNT;
}

function activeDaysBetween(habit: HabitDates, records: DayRecord[], start: string, end: string) {
  if (end < start) return 0;
  let days = dayNumber(start, end);
  for (const period of habit.archivePeriods) {
    const from = period.startDate > start ? period.startDate : start;
    const through = period.endDate && period.endDate <= end ? addDays(period.endDate, -1) : end;
    if (from <= through) days -= dayNumber(from, through);
  }
  // Keep a recorded day when the user archives the habit after logging on that date.
  return days + records.filter(record => record.date >= start && record.date <= end && isPausedOn(habit, record.date)).length;
}

export type RatePeriod = 7 | 30 | 'all';

export function ratePeriodStart(period: RatePeriod, today: string) {
  return period === 'all' ? undefined : addDays(today, 1 - period);
}

export function habitRateDates(start: string, today: string) {
  const span = Math.max(0, dayNumber(start, today) - 1);
  const segments = Math.min(span, 44);
  return segments ? Array.from({ length: segments + 1 }, (_, index) => addDays(start, Math.round(index * span / segments))) : [today];
}

export function habitRateHistory(habit: HabitDates, records: DayRecord[], dates: string[], today: string, periodStart = habit.startDate) {
  const start = periodStart > habit.startDate ? periodStart : habit.startDate;
  const entries = records.filter(record => record.date >= start && record.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  const last = entries.at(-1)?.date === today ? today : addDays(today, -1);
  let practiced = 0;
  return dates.map(date => {
    const through = date < last ? date : last;
    while (practiced < entries.length && entries[practiced].date <= through) practiced++;
    const days = activeDaysBetween(habit, entries, start, through);
    return { date, days, practiced, rate: days ? Math.round(practiced / days * 100) : null };
  });
}

export function habitStats(habit: HabitDates, records: DayRecord[], today: string, periodStart = habit.startDate) {
  const start = periodStart > habit.startDate ? periodStart : habit.startDate;
  const through = records.some(record => record.date === today) ? today : addDays(today, -1);
  const days = activeDaysBetween(habit, records, start, through);
  const entries = records.filter(record => record.date >= start && record.date <= through).sort((a, b) => a.date.localeCompare(b.date));
  const resumes = new Set(habit.archivePeriods.flatMap(period => period.endDate ? [period.endDate] : []));
  const lastResume = habit.archivePeriods.at(-1)?.endDate;
  let last = '';
  let runningStreak = 0;
  let bestStreak = 0;
  let times = 0;
  for (const { date, count } of entries) {
    times += count;
    runningStreak = last && addDays(last, 1) === date && !resumes.has(date) ? runningStreak + 1 : 1;
    bestStreak = Math.max(bestStreak, runningStreak);
    last = date;
  }
  return {
    days, practiced: entries.length, times, bestStreak,
    rate: days ? Math.round(entries.length / days * 100) : null,
    currentStreak: last === through && canRecordToday(habit, today) && (!lastResume || lastResume <= through) ? runningStreak : 0,
    activeDays: activeDaysBetween(habit, records, habit.startDate, today),
  };
}
