import { t } from '../i18n';
import {
  dayNumber, DEFAULT_HABIT_COLOR, isDateKey, isHabitColor, isRecordCount, legacyArchivePeriods, type ArchivePeriod, type DayRecord, type Habit,
} from './challenge';
import { isPracticeFields, type PracticeFields } from './habitPractice';
import { DEFAULT_REMINDER_MESSAGE } from '../content/reminders';

export const TRANSFER_MIME = 'application/json';
export const TRANSFER_FOLDER = 'ONE DAY ONE';
export const MAX_TRANSFER_BYTES = 8 * 1024 * 1024;
const FORMAT = 'one-day-one-challenges';
const VERSION = 3;

export type TransferHabit = Pick<Habit, 'title' | 'category' | 'startDate' | 'color' | 'archivePeriods'> & {
  records: DayRecord[];
  entries?: PracticeFields[];
  reminders: { time: string; message: string; enabled: boolean }[];
};

export const transferTitleKey = (title: string) => title.trim().toLowerCase();
export const validTransferTitle = (title: string) => Boolean(title.trim()) && title.trim().length <= 60;

export class HabitTitleError extends Error {}

export function habitTitleIssue(title: string, existingTitles: readonly string[] = []) {
  if (!title.trim()) return t('습관 이름을 입력해 주세요.');
  if (!validTransferTitle(title)) return t('습관 이름은 60자까지 입력할 수 있어요.');
  if (existingTitles.some(value => transferTitleKey(value) === transferTitleKey(title))) {
    return t('이미 사용 중인 습관 이름이에요.');
  }
  return '';
}

export function isObject(input: unknown): input is Record<string, unknown> {
  return input !== null && typeof input === 'object' && !Array.isArray(input);
}

export function parseArchivePeriods(input: unknown, start: string): ArchivePeriod[] | undefined {
  if (!Array.isArray(input)) return;
  const periods: ArchivePeriod[] = [];
  for (const value of input) {
    if (!isObject(value) || !isDateKey(value.startDate) || value.startDate < start) return;
    const { startDate, endDate } = value;
    if (endDate !== undefined && (!isDateKey(endDate) || endDate < startDate)) return;
    const previous = periods.at(-1);
    if (previous && (!previous.endDate || previous.endDate > startDate)) return;
    periods.push({ startDate, endDate });
  }
  return periods;
}

function parseHabit(input: unknown, legacy: boolean): TransferHabit | undefined {
  if (!isObject(input)) return;
  const { title, category, startDate, records, reminders } = input;
  if (typeof title !== 'string' || !validTransferTitle(title) || typeof category !== 'string' || !category.trim()
    || category.length > 120 || !isDateKey(startDate) || !Array.isArray(records) || !Array.isArray(reminders) || reminders.length > 1440) return;
  const { status, targetDays } = input;
  if (legacy && ((status !== 'active' && status !== 'completed') || (targetDays !== 30 && targetDays !== 60 && targetDays !== 90)
    || records.length > targetDays)) return;

  const color = legacy ? DEFAULT_HABIT_COLOR : input.color;
  const archivePeriods = legacy ? legacyArchivePeriods(startDate, input.targetDays, input.status) : parseArchivePeriods(input.archivePeriods, startDate);
  if (!isHabitColor(color) || !archivePeriods) return;
  const output: TransferHabit = { title: title.trim(), category, startDate, color, archivePeriods, records: [], reminders: [] };
  const dates = new Set<string>();
  for (const record of records) {
    if (!isObject(record) || !isDateKey(record.date) || record.date < startDate || dates.has(record.date)) return;
    dates.add(record.date);
    if (legacy && (dayNumber(startDate, record.date) > Number(targetDays) || (record.outcome !== 'success' && record.outcome !== 'failure'))) return;
    if (legacy && record.outcome === 'failure') continue;
    const count = legacy && record.outcome === 'success' ? 1 : record.count;
    if (!isRecordCount(count)) return;
    output.records.push({ date: record.date, count });
  }
  if (input.entries !== undefined) {
    if (!Array.isArray(input.entries)) return;
    const remaining = new Map(output.records.map(record => [record.date, record.count]));
    output.entries = [];
    for (const entry of input.entries) {
      if (!isPracticeFields(entry)) return;
      const count = remaining.get(entry.date) ?? 0;
      if (!count) return;
      remaining.set(entry.date, count - 1);
      output.entries.push({ date: entry.date, time: entry.time, note: entry.note });
    }
  }
  const times = new Set<string>();
  for (const reminder of reminders) {
    if (!isObject(reminder) || typeof reminder.time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(reminder.time)
      || times.has(reminder.time) || typeof reminder.message !== 'string' || !reminder.message.trim() || reminder.message.length > 180
      || typeof reminder.enabled !== 'boolean') return;
    times.add(reminder.time);
    const message = legacy && isObject(input.plan) && input.plan.response === reminder.message ? DEFAULT_REMINDER_MESSAGE : reminder.message;
    output.reminders.push({ time: reminder.time, message, enabled: reminder.enabled });
  }
  return output;
}

export function readTransfer(text: string): TransferHabit[] {
  assertTransferSize(text);
  let file: unknown;
  try { file = JSON.parse(text.replace(/^\uFEFF/, '')); }
  catch { throw new Error(t('파일을 읽을 수 없어요. ONE DAY ONE에서 내보낸 JSON 파일을 골라 주세요.')); }
  if (!isObject(file) || file.format !== FORMAT || (file.version !== 1 && file.version !== 2 && file.version !== VERSION)) {
    throw new Error(t('지원하는 ONE DAY ONE 습관 파일인지 확인해 주세요.'));
  }
  const legacy = file.version === 1;
  const entries = legacy ? file.challenges : file.habits;
  if (!Array.isArray(entries) || entries.length === 0) throw new Error(t('파일에 가져올 습관이 없어요.'));
  return entries.map((value, index) => {
    const habit = parseHabit(value, legacy);
    if (!habit) throw new Error(t('파일의 {0}번째 습관에 잘못된 정보가 있어요.', index + 1));
    return habit;
  });
}

export function writeTransfer(habits: TransferHabit[]) {
  const serialize = (entries: TransferHabit[]) => JSON.stringify({ format: FORMAT, version: VERSION, habits: entries });
  return serialize(readTransfer(serialize(habits)));
}

function assertTransferSize(text: string) {
  let bytes = 0;
  for (const char of text) {
    const point = char.codePointAt(0) ?? 0;
    bytes += point <= 0x7f ? 1 : point <= 0x7ff ? 2 : point <= 0xffff ? 3 : 4;
    if (bytes > MAX_TRANSFER_BYTES) throw new Error(t('파일이 너무 커요. 최대 8MB까지 옮길 수 있어요.'));
  }
}
