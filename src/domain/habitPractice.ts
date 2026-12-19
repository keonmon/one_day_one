import { t } from '../i18n';
import { isDateKey, isPausedOn, MAX_DAILY_COUNT, type DayRecord, type Habit } from './challenge';

export const FREE_DATE_CHANGES = 10;
export const MAX_PRACTICE_NOTE_LENGTH = 100;
export const DATE_CHANGES_SETTING = 'practice_date_changes_used';
export function dateChangeLimitMessage() { return t('날짜 변경 {0}회를 모두 사용했어요. 메모와 실천 시간은 계속 수정할 수 있어요.', FREE_DATE_CHANGES); }

export type PracticeFields = { date: string; time: string; note: string };
export type HabitPractice = PracticeFields & { id: number; habitId: number };
export type PracticeChange = {
  habitId: number;
  days: DayRecord[];
  entry?: HabitPractice;
  removedId?: number;
  dateChangesUsed?: number;
};

export function localPracticeTime(now: Date) {
  return [now.getHours(), now.getMinutes(), now.getSeconds()].map(value => String(value).padStart(2, '0')).join(':');
}

const validTime = (time: string) => /^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(time);
const validNote = (note: string) => note.length <= MAX_PRACTICE_NOTE_LENGTH && !/[\r\n]/.test(note);

export function isPracticeFields(input: unknown): input is PracticeFields {
  if (!input || typeof input !== 'object') return false;
  const value = input as Partial<PracticeFields>;
  return isDateKey(value.date) && typeof value.time === 'string' && validTime(value.time)
    && typeof value.note === 'string' && validNote(value.note);
}

export function normalizePracticeFields(fields: PracticeFields): PracticeFields {
  const date = fields.date.trim();
  const time = fields.time.trim();
  const normalized = { date, time: time.length === 5 ? time + ':00' : time, note: fields.note.trim() };
  if (!isDateKey(date)) throw new Error(t('날짜를 YYYY-MM-DD 형식으로 입력해 주세요.'));
  if (!validTime(normalized.time)) throw new Error(t('시간을 24시간제 HH:MM 형식으로 입력해 주세요.'));
  if (!validNote(normalized.note)) throw new Error(t('메모는 100자 이내 한 줄로 입력해 주세요.'));
  return normalized;
}

export function parseDateChangesUsed(value: string | undefined) {
  const used = Number(value);
  return Number.isSafeInteger(used) && used > 0 ? Math.min(FREE_DATE_CHANGES, used) : 0;
}

export function validatePracticeDateMove(entry: HabitPractice, fields: PracticeFields,
  habit: Pick<Habit, 'startDate' | 'archivePeriods'>, today: string, used: number) {
  if (entry.date === fields.date) return used;
  if (fields.date < habit.startDate || fields.date > today || isPausedOn(habit, fields.date)) {
    throw new Error(t('습관 시작일부터 오늘까지의 진행 날짜로 옮길 수 있어요.'));
  }
  if (used >= FREE_DATE_CHANGES) throw new Error(dateChangeLimitMessage());
  return used + 1;
}

export function updatePracticeCount(count: number, change: 1 | -1) {
  const next = Math.max(0, count + change);
  if (next > MAX_DAILY_COUNT) throw new Error(t('하루에 기록할 수 있는 최대 횟수에 도달했어요.'));
  return next;
}

export function applyPracticeDays(records: DayRecord[], changed: DayRecord[]) {
  if (!changed.length) return records;
  const dates = new Set(changed.map(day => day.date));
  return [...records.filter(day => !dates.has(day.date)), ...changed.filter(day => day.count > 0)];
}

export function practiceEntryOrdinals(entries: readonly HabitPractice[]) {
  const counts = new Map<string, number>();
  const positions = new Map<number, number>();
  for (const entry of [...entries].sort((a, b) => a.id - b.id)) {
    const key = entry.habitId + ':' + entry.date;
    const ordinal = (counts.get(key) ?? 0) + 1;
    counts.set(key, ordinal);
    positions.set(entry.id, ordinal);
  }
  return positions;
}

export function comparePracticeNewest(a: HabitPractice, b: HabitPractice) {
  return b.date.localeCompare(a.date) || b.time.localeCompare(a.time) || b.id - a.id;
}
