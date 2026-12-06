import { dayNumber, type Challenge, type DayRecord } from './challenge';

export const TRANSFER_MIME = 'application/json';
export const TRANSFER_FOLDER = 'ONE DAY ONE';
export const MAX_TRANSFER_BYTES = 8 * 1024 * 1024;
const FORMAT = 'one-day-one-challenges';
const VERSION = 1;

export type TransferChallenge = Pick<Challenge, 'title' | 'category' | 'startDate' | 'targetDays' | 'status' | 'plan'> & {
  records: DayRecord[];
  reminders: { time: string; message: string; enabled: boolean }[];
};

export const transferTitleKey = (title: string) => title.trim().toLowerCase();
export const validTransferTitle = (title: string) => Boolean(title.trim()) && title.trim().length <= 60;

function isObject(input: unknown): input is Record<string, unknown> {
  return Boolean(input) && typeof input === 'object' && !Array.isArray(input);
}

function isDate(input: unknown): input is string {
  if (typeof input !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(input)) return false;
  const date = new Date(input + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === input;
}

function isText(input: unknown, max: number, optional = false): input is string {
  return typeof input === 'string' && input.length <= max && (optional || Boolean(input.trim()));
}

function parseChallenge(input: unknown): TransferChallenge | undefined {
  if (!isObject(input)) return;
  const { title, category, startDate, targetDays, status, records, plan, reminders } = input;
  if (typeof title !== 'string' || !validTransferTitle(title) || !isText(category, 120) || !isDate(startDate)
    || (targetDays !== 30 && targetDays !== 60 && targetDays !== 90)
    || (status !== 'active' && status !== 'completed')
    || !Array.isArray(records) || records.length > targetDays
    || !Array.isArray(reminders) || reminders.length > 1440) return;
  const output: TransferChallenge = { title: title.trim(), category, startDate, targetDays, status, records: [], reminders: [] };
  if (plan !== undefined) {
    if (!isObject(plan) || !isText(plan.reason, 180, true) || !isText(plan.response, 180)) return;
    output.plan = { reason: plan.reason, response: plan.response };
  }
  const dates = new Set<string>();
  for (const record of records) {
    if (!isObject(record) || !isDate(record.date) || dates.has(record.date)
      || (record.outcome !== 'success' && record.outcome !== 'failure')) return;
    const day = dayNumber(startDate, record.date);
    if (day < 1 || day > targetDays) return;
    dates.add(record.date);
    output.records.push({ date: record.date, outcome: record.outcome });
  }
  const times = new Set<string>();
  for (const reminder of reminders) {
    if (!isObject(reminder) || typeof reminder.time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(reminder.time)
      || times.has(reminder.time) || !isText(reminder.message, 180) || typeof reminder.enabled !== 'boolean') return;
    times.add(reminder.time);
    output.reminders.push({ time: reminder.time, message: reminder.message, enabled: reminder.enabled });
  }
  return output;
}

export function readTransfer(text: string): TransferChallenge[] {
  assertTransferSize(text);
  let file: unknown;
  try { file = JSON.parse(text.replace(/^\uFEFF/, '')); }
  catch { throw new Error('파일을 읽을 수 없어요. ONE DAY ONE에서 내보낸 JSON 파일을 골라 주세요.'); }
  if (!isObject(file) || file.format !== FORMAT || file.version !== VERSION
    || !Array.isArray(file.challenges) || !file.challenges.length) {
    throw new Error('지원하는 ONE DAY ONE 챌린지 파일인지 확인해 주세요.');
  }
  return file.challenges.map((input: unknown, index: number) => {
    const challenge = parseChallenge(input);
    if (!challenge) throw new Error(`파일의 ${index + 1}번째 챌린지에 잘못된 정보가 있어요.`);
    return challenge;
  });
}

export function writeTransfer(challenges: TransferChallenge[]) {
  const text = JSON.stringify({ format: FORMAT, version: VERSION, challenges });
  return JSON.stringify({ format: FORMAT, version: VERSION, challenges: readTransfer(text) });
}

function assertTransferSize(text: string) {
  let bytes = 0;
  for (const char of text) {
    const point = char.codePointAt(0) ?? 0;
    bytes += point <= 0x7f ? 1 : point <= 0x7ff ? 2 : point <= 0xffff ? 3 : 4;
    if (bytes > MAX_TRANSFER_BYTES) throw new Error('파일이 너무 커요. 최대 8MB까지 옮길 수 있어요.');
  }
}
