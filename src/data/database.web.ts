import { t, readLanguagePreference, type AppLanguage } from '../i18n';
import {
  canRecordToday, DEFAULT_HABIT_COLOR, isDateKey, isHabitColor, isRecordCount, legacyArchivePeriods, localDateKey,
  nextArchivePeriods, type DayRecord, type Habit, type HabitColor,
} from '../domain/challenge';
import { applyPracticeDays, DATE_CHANGES_SETTING, isPracticeFields, normalizePracticeFields, parseDateChangesUsed,
  updatePracticeCount, validatePracticeDateMove, type HabitPractice, type PracticeChange, type PracticeFields } from '../domain/habitPractice';
import { HabitTitleError, habitTitleIssue, isObject, parseArchivePeriods, transferTitleKey, type TransferHabit } from '../domain/challengeTransfer';
import { demoHabits, uniqueDemoTitle } from './demoChallenges';
import { DEFAULT_REMINDER_MESSAGE } from '../content/reminders';
import { parseSeenHabitBadges, SEEN_HABIT_BADGES_SETTING, type SeenHabitBadges } from '../domain/habitBadges';
import { parseHabitSort, type HabitList, type HabitSort } from '../domain/habitSort';

export type ChallengeReminder = { id: number; challengeId: number; time: string; message: string; enabled: boolean };
type WebStore = {
  challenges: Habit[];
  records: Record<number, DayRecord[]>;
  entries: HabitPractice[];
  nextEntryId: number;
  reminders: ChallengeReminder[];
  settings: Record<string, string>;
  nextChallengeId: number;
  nextReminderId: number;
};

const STORAGE_KEY = `one-day-one.web-preview.${process.env.EXPO_PUBLIC_PREVIEW_ID || 'local'}.v1`;
let state: WebStore | undefined;

function parseStore(saved: string | null): WebStore {
  const data: WebStore = { challenges: [], records: {}, entries: [], reminders: [], settings: {}, nextChallengeId: 1, nextReminderId: 1, nextEntryId: 1 };
  if (!saved) return data;
  let input: unknown;
  try { input = JSON.parse(saved); }
  catch { return data; }
  if (!isObject(input)) return data;
  if (isObject(input.settings)) {
    data.settings = Object.fromEntries(Object.entries(input.settings).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
  }
  if (Array.isArray(input.reminders)) {
    data.reminders = input.reminders.filter((row): row is ChallengeReminder => isObject(row) && typeof row.id === 'number'
      && Number.isSafeInteger(row.id) && typeof row.challengeId === 'number' && Number.isSafeInteger(row.challengeId)
      && typeof row.time === 'string' && typeof row.message === 'string' && typeof row.enabled === 'boolean');
  }
  if (Array.isArray(input.challenges)) {
    const legacyMessages = new Map<number, string>();
    for (const row of input.challenges) {
      if (!isObject(row) || typeof row.id !== 'number' || !Number.isSafeInteger(row.id) || !isDateKey(row.startDate)
        || typeof row.title !== 'string' || typeof row.category !== 'string') continue;
      const { id, title, category, startDate } = row;
      if (isObject(row.plan) && typeof row.plan.response === 'string') legacyMessages.set(id, row.plan.response);
      data.challenges.push({
        id, title, category, startDate, color: isHabitColor(row.color) ? row.color : DEFAULT_HABIT_COLOR,
        archivePeriods: parseArchivePeriods(row.archivePeriods, startDate) ?? legacyArchivePeriods(startDate, row.targetDays, row.status),
        importedOn: isDateKey(row.importedOn) ? row.importedOn : undefined, ...summaryFor(data.reminders.filter(reminder => reminder.challengeId === id)),
      });
    }
    data.reminders = data.reminders.map(row => legacyMessages.get(row.challengeId) === row.message
      ? { ...row, message: DEFAULT_REMINDER_MESSAGE } : row);
  }
  if (isObject(input.records)) {
    for (const [id, rows] of Object.entries(input.records)) {
      if (!/^\d+$/.test(id) || !Array.isArray(rows)) continue;
      const byDate = new Map<string, DayRecord>();
      for (const row of rows) {
        if (!isObject(row) || !isDateKey(row.date) || row.outcome === 'failure') continue;
        const count = row.outcome === 'success' ? 1 : row.count;
        if (isRecordCount(count)) byDate.set(row.date, { date: row.date, count });
      }
      data.records[Number(id)] = [...byDate.values()];
    }
  }
  if (!data.settings.last_challenge_import) {
    const latest = data.challenges.flatMap(item => item.importedOn ?? []).sort().at(-1);
    if (latest) data.settings.last_challenge_import = latest;
  }
  if (Array.isArray(input.entries)) {
    const habits = new Set(data.challenges.map(habit => habit.id));
    const ids = new Set<number>();
    const remaining = new Map(Object.entries(data.records).flatMap(([id, days]) =>
      days.map(day => [id + ':' + day.date, day.count] as const)));
    for (const row of input.entries) {
      if (!isObject(row)) continue;
      const { id, habitId } = row;
      if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1 || ids.has(id)
        || typeof habitId !== 'number' || !habits.has(habitId) || !isPracticeFields(row)) continue;
      const key = habitId + ':' + row.date;
      const count = remaining.get(key) ?? 0;
      if (count < 1) continue;
      remaining.set(key, count - 1);
      ids.add(id);
      data.entries.push({ id, habitId, date: row.date, time: row.time, note: row.note });
    }
  }
  data.nextEntryId = nextId(input.nextEntryId, data.entries);
  data.nextChallengeId = nextId(input.nextChallengeId, data.challenges);
  data.nextReminderId = nextId(input.nextReminderId, data.reminders);
  return data;
}

function nextId(saved: unknown, rows: { id: number }[]) {
  const minimum = rows.reduce((next, row) => Math.max(next, row.id + 1), 1);
  return typeof saved === 'number' && Number.isSafeInteger(saved) ? Math.max(saved, minimum) : minimum;
}

function store() {
  state ??= parseStore(typeof localStorage === 'undefined' ? null : localStorage.getItem(STORAGE_KEY));
  return state;
}

function persist(data: WebStore) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (cause) {
    throw new Error(t('브라우저에 저장하지 못했어요. 저장 공간이나 브라우저 설정을 확인해 주세요.'), { cause });
  }
  state = data;
}

function setSetting(key: string, value: string) {
  const data = store();
  persist({ ...data, settings: { ...data.settings, [key]: value } });
}

export async function getSeenHabitBadges() { return parseSeenHabitBadges(store().settings[SEEN_HABIT_BADGES_SETTING]); }
export async function setSeenHabitBadges(value: SeenHabitBadges) { setSetting(SEEN_HABIT_BADGES_SETTING, JSON.stringify(value)); }

export async function getThemePreference() {
  const theme = store().settings.theme;
  return theme === 'dark' ? true : theme === 'light' ? false : undefined;
}
export async function setThemePreference(isDark: boolean | undefined) { setSetting('theme', isDark === undefined ? 'system' : isDark ? 'dark' : 'light'); }
export async function getLanguagePreference() { return readLanguagePreference(store().settings.language); }
export async function setLanguagePreference(value: AppLanguage | undefined) { setSetting('language', value ?? 'system'); }
export async function getArchiveGuideSeen() { return store().settings.archive_guide_seen === 'true'; }
export async function getOnboardingComplete() { return store().settings.onboarding_complete === 'true'; }
export async function setOnboardingComplete() { setSetting('onboarding_complete', 'true'); }
export async function getLastChallengeExport() { return store().settings.last_challenge_export; }
export async function getLastChallengeImport() { return store().settings.last_challenge_import; }
export async function setLastChallengeExport(date: string) { setSetting('last_challenge_export', date); }
export async function getPrimaryHabitId() { return Number(store().settings.primary_challenge) || null; }
export async function setPrimaryHabitId(id: number | null) { setSetting('primary_challenge', id === null ? '' : String(id)); }
export async function getHabitOrder(): Promise<number[]> {
  const saved = store().settings.challenge_order;
  if (!saved) return [];
  try {
    const value: unknown = JSON.parse(saved);
    return Array.isArray(value) ? value.filter(Number.isSafeInteger) : [];
  } catch { return []; }
}
export async function setHabitOrder(ids: number[]) { setSetting('challenge_order', JSON.stringify(ids)); }

export async function getHabitSort(list: HabitList) { return parseHabitSort(list, store().settings[`habit_sort_${list}`]); }
export async function setHabitSort(list: HabitList, sort: HabitSort) { setSetting(`habit_sort_${list}`, sort); }

export async function listHabits() { return [...store().challenges].sort((a, b) => a.id - b.id); }
export async function listAllRecords(): Promise<Record<number, DayRecord[]>> { return store().records; }
export async function listRecords(id: number) { return [...(store().records[id] ?? [])].sort((a, b) => a.date.localeCompare(b.date)); }

export async function listPracticeEntries(habitId?: number) {
  const entries = store().entries;
  return habitId === undefined ? [...entries] : entries.filter(entry => entry.habitId === habitId);
}
export async function getPracticeDateChangesUsed() { return parseDateChangesUsed(store().settings[DATE_CHANGES_SETTING]); }

function insertHabit(data: WebStore, habit: TransferHabit, importedOn?: string): WebStore {
  const { records, reminders, entries = [], ...fields } = habit;
  const id = data.nextChallengeId;
  return {
    ...data,
    challenges: [...data.challenges, { ...fields, id, importedOn, title: habit.title.trim(), ...summaryFor(reminders) }],
    records: { ...data.records, [id]: records },
    entries: [...data.entries, ...entries.map((entry, index) => ({ ...entry, id: data.nextEntryId + index, habitId: id }))],
    nextEntryId: data.nextEntryId + entries.length,
    reminders: [...data.reminders, ...reminders.map((reminder, index) => ({ ...reminder, id: data.nextReminderId + index, challengeId: id }))],
    nextChallengeId: id + 1, nextReminderId: data.nextReminderId + reminders.length,
  };
}

export async function createHabit(habit: TransferHabit, finishOnboarding = false) {
  const data = store();
  const titleIssue = habitTitleIssue(habit.title, data.challenges.map(row => row.title));
  if (titleIssue) throw new HabitTitleError(titleIssue);
  const next = insertHabit(data, habit);
  persist(finishOnboarding ? { ...next, settings: { ...next.settings, onboarding_complete: 'true' } } : next);
  return data.nextChallengeId;
}

export async function importChallenge(habit: TransferHabit, title: string, importedOn: string) {
  const data = store();
  if (data.challenges.some(row => transferTitleKey(row.title) === transferTitleKey(title))) return false;
  persist({ ...insertHabit(data, { ...habit, title }, importedOn), settings: { ...data.settings, last_challenge_import: importedOn } });
  return true;
}

export async function changeTodayPractice(id: number, date: string, time: string, change: 1 | -1): Promise<PracticeChange> {
  const data = store();
  const habit = data.challenges.find(item => item.id === id);
  if (!habit || date !== localDateKey() || !canRecordToday(habit, date)) throw new Error(t('진행 중인 습관의 오늘 기록만 변경할 수 있어요.'));
  const records = data.records[id] ?? [];
  const previous = records.find(record => record.date === date)?.count ?? 0;
  const count = updatePracticeCount(previous, change);
  if (previous === count) return { habitId: id, days: [] };
  const days = [{ date, count }];
  const entry = change > 0 ? { ...normalizePracticeFields({ date, time, note: '' }), id: data.nextEntryId, habitId: id } : undefined;
  const removedId = change < 0 ? data.entries.findLast(item => item.habitId === id && item.date === date)?.id : undefined;
  persist({
    ...data, records: { ...data.records, [id]: applyPracticeDays(records, days) },
    entries: entry ? [...data.entries, entry] : data.entries.filter(item => item.id !== removedId),
    nextEntryId: data.nextEntryId + Number(Boolean(entry)),
  });
  return { habitId: id, days, entry, removedId };
}

export async function editHabitPractice(entryId: number, draft: PracticeFields): Promise<PracticeChange> {
  const fields = normalizePracticeFields(draft);
  const data = store();
  const current = data.entries.find(item => item.id === entryId);
  const habit = current && data.challenges.find(item => item.id === current.habitId);
  if (!current || !habit) throw new Error(t('수정할 실천 기록을 찾지 못했어요.'));
  const used = parseDateChangesUsed(data.settings[DATE_CHANGES_SETTING]);
  const dateChangesUsed = validatePracticeDateMove(current, fields, habit, localDateKey(), used);
  const records = data.records[habit.id] ?? [];
  const countAt = (date: string) => records.find(record => record.date === date)?.count ?? 0;
  const days = current.date === fields.date ? [] : [
    { date: current.date, count: updatePracticeCount(countAt(current.date), -1) },
    { date: fields.date, count: updatePracticeCount(countAt(fields.date), 1) },
  ];
  const entry = { ...current, ...fields };
  persist({
    ...data, records: { ...data.records, [habit.id]: applyPracticeDays(records, days) },
    entries: data.entries.map(item => item.id === entryId ? entry : item),
    settings: { ...data.settings, [DATE_CHANGES_SETTING]: String(dateChangesUsed) },
  });
  return { habitId: habit.id, days, entry, dateChangesUsed };
}

export async function deleteHabitPractice(entryId: number): Promise<PracticeChange> {
  const data = store();
  const entry = data.entries.find(item => item.id === entryId);
  if (!entry) throw new Error(t('삭제할 실천 기록을 찾지 못했어요.'));
  const { habitId, date } = entry;
  const records = data.records[habitId] ?? [];
  const count = updatePracticeCount(records.find(day => day.date === date)?.count ?? 0, -1);
  const days = [{ date, count }];
  persist({
    ...data, records: { ...data.records, [habitId]: applyPracticeDays(records, days) },
    entries: data.entries.filter(item => item.id !== entryId),
  });
  return { habitId, days, removedId: entryId };
}

export async function setHabitArchived(id: number, archived: boolean) {
  const data = store();
  const habit = data.challenges.find(item => item.id === id);
  if (!habit) throw new Error(t('습관을 찾지 못했어요.'));
  const archivePeriods = nextArchivePeriods(habit, archived, localDateKey());
  if (archivePeriods !== habit.archivePeriods) persist({
    ...data,
    challenges: data.challenges.map(item => item.id === id ? { ...item, archivePeriods } : item),
    settings: archived ? { ...data.settings, archive_guide_seen: 'true' } : data.settings,
  });
  return archivePeriods;
}

export async function setHabitColor(id: number, color: HabitColor) {
  const data = store();
  persist({ ...data, challenges: data.challenges.map(item => item.id === id ? { ...item, color } : item) });
}

function summaryFor(reminders: { time: string; enabled: boolean }[]) {
  const first = reminders.reduce<string | undefined>((earliest, row) =>
    row.enabled && (!earliest || row.time < earliest) ? row.time : earliest, undefined);
  return { reminderEnabled: Boolean(first), reminderTime: first ?? '20:00' };
}
function persistReminders(data: WebStore, id: number, reminders: ChallengeReminder[]) {
  const summary = summaryFor(reminders.filter(row => row.challengeId === id));
  persist({ ...data, reminders, challenges: data.challenges.map(item => item.id === id ? { ...item, ...summary } : item) });
}
function editReminder(id: number, patch?: Partial<ChallengeReminder>) {
  const data = store();
  const reminder = data.reminders.find(item => item.id === id);
  if (!reminder) return;
  const next = patch ? data.reminders.map(item => item.id === id ? { ...item, ...patch } : item) : data.reminders.filter(item => item.id !== id);
  persistReminders(data, reminder.challengeId, next);
}
export async function listChallengeReminders(challengeId: number) {
  return store().reminders.filter(row => row.challengeId === challengeId).sort((a, b) => a.time.localeCompare(b.time) || a.id - b.id);
}
export async function addChallengeReminder(challengeId: number, time: string, message: string) {
  const data = store();
  if (!data.challenges.some(habit => habit.id === challengeId)) throw new Error(t('습관을 찾지 못했어요.'));
  const next = { id: data.nextReminderId, challengeId, time, message: message.trim(), enabled: true };
  persistReminders({ ...data, nextReminderId: data.nextReminderId + 1 }, challengeId, [...data.reminders, next]);
}
export async function updateChallengeReminder(id: number, time: string, message: string) { editReminder(id, { time, message: message.trim() }); }
export async function deleteChallengeReminder(id: number) { editReminder(id); }
export async function setReminderEnabled(id: number, enabled: boolean) { editReminder(id, { enabled }); }

export async function deleteHabit(id: number) {
  const data = store();
  const records = { ...data.records };
  delete records[id];
  persist({ ...data, records, challenges: data.challenges.filter(item => item.id !== id),
    entries: data.entries.filter(item => item.habitId !== id), reminders: data.reminders.filter(item => item.challengeId !== id) });
}

export async function seedDemoData(today: string) {
  let data = store();
  const existing = new Set(data.challenges.map(item => item.id));
  const titles = new Set(data.challenges.map(item => item.title));
  for (const { key, ...sample } of demoHabits(today)) {
    if (existing.has(Number(data.settings[key]))) continue;
    const id = data.nextChallengeId;
    data = insertHabit(data, { ...sample, title: uniqueDemoTitle(sample.title, titles) });
    data = { ...data, settings: { ...data.settings, [key]: String(id) } };
  }
  persist(data);
}
