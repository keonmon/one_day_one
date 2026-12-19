import { t, readLanguagePreference, type AppLanguage } from '../i18n';
import * as SQLite from 'expo-sqlite';
import {
  canRecordToday, DEFAULT_HABIT_COLOR, isHabitColor, legacyArchivePeriods, localDateKey, nextArchivePeriods,
  type DayRecord, type Habit, type HabitColor,
} from '../domain/challenge';
import { DATE_CHANGES_SETTING, normalizePracticeFields, parseDateChangesUsed, updatePracticeCount, validatePracticeDateMove,
  type HabitPractice, type PracticeChange, type PracticeFields } from '../domain/habitPractice';
import { HabitTitleError, habitTitleIssue, parseArchivePeriods, transferTitleKey, type TransferHabit } from '../domain/challengeTransfer';
import { DEFAULT_REMINDER_MESSAGE } from '../content/reminders';
import { demoHabits, uniqueDemoTitle } from './demoChallenges';
import { parseSeenHabitBadges, SEEN_HABIT_BADGES_SETTING, type SeenHabitBadges } from '../domain/habitBadges';
import { parseHabitSort, type HabitList, type HabitSort } from '../domain/habitSort';

const DATABASE_NAME = 'one-day-one.db';
const SCHEMA_VERSION = 3;
let pending: Promise<SQLite.SQLiteDatabase> | undefined;
let writeQueue = Promise.resolve();

export type ChallengeReminder = { id: number; challengeId: number; time: string; message: string; enabled: boolean };
const SETTING = 'INSERT INTO app_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value';

export function database() {
  pending ??= openDatabase().then(async db => {
    try {
      await db.execAsync('PRAGMA journal_mode=WAL');
      await migrateDatabase(db);
      return db;
    } catch (error) {
      await closeDatabase(db);
      throw error;
    }
  }).catch(error => {
    pending = undefined;
    throw error;
  });
  return pending;
}

async function openDatabase(useNewConnection = false) {
  const db = await SQLite.openDatabaseAsync(DATABASE_NAME, { useNewConnection });
  try {
    await db.execAsync('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;');
    return db;
  } catch (error) {
    await closeDatabase(db);
    throw error;
  }
}

async function closeDatabase(db: SQLite.SQLiteDatabase) {
  await db.closeAsync().catch(error => console.warn('[SQLite] 연결을 닫지 못했어요.', error));
}

async function runInTransaction<T>(db: SQLite.SQLiteDatabase, work: (connection: SQLite.SQLiteDatabase) => Promise<T>) {
  await db.execAsync('BEGIN IMMEDIATE');
  try {
    const result = await work(db);
    await db.execAsync('COMMIT');
    return result;
  } catch (error) {
    await db.execAsync('ROLLBACK').catch(() => {});
    throw error;
  }
}

function writeTransaction<T>(work: (connection: SQLite.SQLiteDatabase) => Promise<T>) {
  const request = writeQueue.then(async () => {
    await database();
    const db = await openDatabase(true);
    try { return await runInTransaction(db, work); }
    finally { await closeDatabase(db); }
  });
  writeQueue = request.then(() => {}, () => {});
  return request;
}

async function migrateDatabase(db: SQLite.SQLiteDatabase) {
  const version = (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version ?? 0;
  if (version > SCHEMA_VERSION) throw new Error(t('앱을 업데이트한 뒤 저장된 데이터를 다시 열어 주세요.'));
  if (version === SCHEMA_VERSION) return;
  await runInTransaction(db, async tx => {
    if (version === 0) {
      await tx.execAsync(`
        CREATE TABLE IF NOT EXISTS challenges(id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT NOT NULL,category TEXT NOT NULL,start_date TEXT NOT NULL,target_days INTEGER NOT NULL DEFAULT 30,status TEXT NOT NULL DEFAULT 'active',reminder_enabled INTEGER NOT NULL DEFAULT 1,reminder_time TEXT NOT NULL DEFAULT '20:00');
        CREATE TABLE IF NOT EXISTS daily_records(challenge_id INTEGER NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,date TEXT NOT NULL,outcome TEXT NOT NULL CHECK(outcome IN ('success','failure')),PRIMARY KEY(challenge_id,date));
        CREATE TABLE IF NOT EXISTS app_settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS challenge_reminders(id INTEGER PRIMARY KEY AUTOINCREMENT,challenge_id INTEGER NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,time TEXT NOT NULL,message TEXT NOT NULL,enabled INTEGER NOT NULL DEFAULT 1);
        CREATE TABLE IF NOT EXISTS challenge_imports(challenge_id INTEGER PRIMARY KEY REFERENCES challenges(id) ON DELETE CASCADE,imported_on TEXT NOT NULL);
        INSERT OR IGNORE INTO app_settings(key,value)
          SELECT 'last_challenge_import',MAX(imported_on) FROM challenge_imports HAVING COUNT(*) > 0;
      `);
      await tx.runAsync(`INSERT INTO challenge_reminders(challenge_id,time,message,enabled)
        SELECT c.id,c.reminder_time,?,c.reminder_enabled FROM challenges c
        WHERE NOT EXISTS(SELECT 1 FROM app_settings WHERE key='challenge_reminders_migrated')
        AND NOT EXISTS(SELECT 1 FROM challenge_reminders r WHERE r.challenge_id=c.id)`, DEFAULT_REMINDER_MESSAGE);
      await tx.runAsync(SETTING, 'challenge_reminders_migrated', 'true');
    }
    if (version < 2) await migrateHabitData(tx);
    await tx.execAsync(`
      CREATE TABLE IF NOT EXISTS habit_practice_entries(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        habit_id INTEGER NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
        date TEXT NOT NULL, time TEXT NOT NULL, note TEXT NOT NULL DEFAULT ''
      );
      CREATE INDEX IF NOT EXISTS habit_practice_by_date ON habit_practice_entries(habit_id,date,id);
      PRAGMA user_version=3;
    `);
  });
}

async function migrateHabitData(tx: SQLite.SQLiteDatabase) {
  await tx.execAsync(`
    ALTER TABLE challenges ADD COLUMN color TEXT NOT NULL DEFAULT '${DEFAULT_HABIT_COLOR}';
    ALTER TABLE challenges ADD COLUMN archive_periods TEXT NOT NULL DEFAULT '[]';
    ALTER TABLE daily_records ADD COLUMN count INTEGER NOT NULL DEFAULT 1;
  `);
  const legacy = await tx.getAllAsync<{ id: number; startDate: string; targetDays: number }>(
    "SELECT id,start_date startDate,target_days targetDays FROM challenges WHERE status='completed'",
  );
  const today = localDateKey();
  for (const { id, startDate, targetDays } of legacy) {
    const periods = legacyArchivePeriods(startDate, targetDays, 'completed', today);
    await tx.runAsync('UPDATE challenges SET archive_periods=? WHERE id=?', JSON.stringify(periods), id);
  }
  if (await tx.getFirstAsync("SELECT 1 FROM sqlite_master WHERE type='table' AND name='challenge_plans'")) {
    await tx.runAsync(`UPDATE challenge_reminders SET message=? WHERE EXISTS (
      SELECT 1 FROM challenge_plans p WHERE p.challenge_id=challenge_reminders.challenge_id
        AND p.response=challenge_reminders.message
    )`, DEFAULT_REMINDER_MESSAGE);
  }
  await syncReminderSummary(tx);
  if (await tx.getFirstAsync('PRAGMA foreign_key_check')) {
    console.warn('[SQLite] 이전 버전에서 연결된 습관이 없는 행을 발견했어요.');
  }
}

async function getSetting(key: string) {
  const row = await (await database()).getFirstAsync<{ value: string }>('SELECT value FROM app_settings WHERE key=?', key);
  return row?.value;
}

export async function getSeenHabitBadges() { return parseSeenHabitBadges(await getSetting(SEEN_HABIT_BADGES_SETTING)); }
export function setSeenHabitBadges(value: SeenHabitBadges) {
  return writeTransaction(tx => tx.runAsync(SETTING, SEEN_HABIT_BADGES_SETTING, JSON.stringify(value)));
}

export async function getThemePreference() {
  const theme = await getSetting('theme');
  return theme === 'dark' ? true : theme === 'light' ? false : undefined;
}
export async function setThemePreference(isDark: boolean | undefined) {
  await (await database()).runAsync(SETTING, 'theme', isDark === undefined ? 'system' : isDark ? 'dark' : 'light');
}
export async function getLanguagePreference() { return readLanguagePreference(await getSetting('language')); }
export async function setLanguagePreference(value: AppLanguage | undefined) {
  await (await database()).runAsync(SETTING, 'language', value ?? 'system');
}
export async function getArchiveGuideSeen() { return await getSetting('archive_guide_seen') === 'true'; }
export async function getOnboardingComplete() { return await getSetting('onboarding_complete') === 'true'; }
export async function setOnboardingComplete() { await (await database()).runAsync(SETTING, 'onboarding_complete', 'true'); }
export async function getLastChallengeExport() { return getSetting('last_challenge_export'); }
export async function getLastChallengeImport() { return getSetting('last_challenge_import'); }
export async function setLastChallengeExport(date: string) { await (await database()).runAsync(SETTING, 'last_challenge_export', date); }
export async function getPrimaryHabitId() { return Number(await getSetting('primary_challenge')) || null; }
export async function setPrimaryHabitId(id: number | null) { await (await database()).runAsync(SETTING, 'primary_challenge', id === null ? '' : String(id)); }
export async function getHabitOrder(): Promise<number[]> {
  try {
    const value: unknown = JSON.parse(await getSetting('challenge_order') ?? '[]');
    return Array.isArray(value) ? value.filter(Number.isSafeInteger) : [];
  } catch (error) {
    if (error instanceof SyntaxError) return [];
    throw error;
  }
}
export async function setHabitOrder(ids: number[]) { await (await database()).runAsync(SETTING, 'challenge_order', JSON.stringify(ids)); }

export async function getHabitSort(list: HabitList) { return parseHabitSort(list, await getSetting(`habit_sort_${list}`)); }
export async function setHabitSort(list: HabitList, sort: HabitSort) {
  await (await database()).runAsync(SETTING, `habit_sort_${list}`, sort);
}

function periodsFromRow(row: { startDate: string; archive: string }) {
  const periods = parseArchivePeriods(JSON.parse(row.archive), row.startDate);
  if (!periods) throw new Error(t('습관의 보관 기록을 읽을 수 없어요.'));
  return periods;
}

export async function listHabits(): Promise<Habit[]> {
  type Row = Omit<Habit, 'archivePeriods' | 'importedOn' | 'reminderEnabled' | 'color'> & {
    color: string; archive: string; reminderEnabled: number; importedOn: string | null;
  };
  const rows = await (await database()).getAllAsync<Row>(`
    SELECT c.id,c.title,c.category,c.start_date startDate,c.color,c.archive_periods archive,
      c.reminder_enabled reminderEnabled,c.reminder_time reminderTime,i.imported_on importedOn
    FROM challenges c LEFT JOIN challenge_imports i ON i.challenge_id=c.id ORDER BY c.id
  `);
  return rows.map(({ archive, importedOn, reminderEnabled, color, ...row }) => ({
    ...row, importedOn: importedOn ?? undefined, reminderEnabled: Boolean(reminderEnabled),
    color: isHabitColor(color) ? color : DEFAULT_HABIT_COLOR, archivePeriods: periodsFromRow({ ...row, archive }),
  }));
}

export async function listAllRecords(): Promise<Record<number, DayRecord[]>> {
  const rows = await (await database()).getAllAsync<DayRecord & { challengeId: number }>(
    "SELECT challenge_id challengeId,date,count FROM daily_records WHERE outcome='success' AND count>0 ORDER BY date",
  );
  const records: Record<number, DayRecord[]> = {};
  for (const { challengeId, date, count } of rows) (records[challengeId] ??= []).push({ date, count });
  return records;
}

export async function listRecords(id: number): Promise<DayRecord[]> {
  return (await database()).getAllAsync<DayRecord>("SELECT date,count FROM daily_records WHERE challenge_id=? AND outcome='success' AND count>0 ORDER BY date", id);
}

const INSERT_PRACTICE = 'INSERT INTO habit_practice_entries(habit_id,date,time,note) VALUES(?,?,?,?)';
const PRACTICE_COLUMNS = 'id,habit_id AS habitId,date,time,note';

export async function listPracticeEntries(habitId?: number): Promise<HabitPractice[]> {
  const db = await database();
  return habitId === undefined
    ? db.getAllAsync<HabitPractice>(`SELECT ${PRACTICE_COLUMNS} FROM habit_practice_entries ORDER BY id`)
    : db.getAllAsync<HabitPractice>(`SELECT ${PRACTICE_COLUMNS} FROM habit_practice_entries WHERE habit_id=? ORDER BY id`, habitId);
}

export async function getPracticeDateChangesUsed() {
  return parseDateChangesUsed(await getSetting(DATE_CHANGES_SETTING));
}

const INSERT_RECORD = "INSERT INTO daily_records(challenge_id,date,outcome,count) VALUES(?,?,'success',?)";
async function insertHabit(tx: SQLite.SQLiteDatabase, habit: TransferHabit) {
  const { title, category, startDate, color, archivePeriods, records, reminders, entries = [] } = habit;
  const result = await tx.runAsync('INSERT INTO challenges(title,category,start_date,color,archive_periods) VALUES(?,?,?,?,?)',
    title.trim(), category, startDate, color, JSON.stringify(archivePeriods));
  const id = Number(result.lastInsertRowId);
  for (const { date, count } of records) await tx.runAsync(INSERT_RECORD, id, date, count);
  for (const { date, time, note } of entries) await tx.runAsync(INSERT_PRACTICE, id, date, time, note);
  for (const { time, message, enabled } of reminders) {
    await tx.runAsync('INSERT INTO challenge_reminders(challenge_id,time,message,enabled) VALUES(?,?,?,?)', id, time, message.trim(), Number(enabled));
  }
  await syncReminderSummary(tx, id);
  return id;
}

export function createHabit(habit: TransferHabit, finishOnboarding = false) {
  return writeTransaction(async tx => {
    const rows = await tx.getAllAsync<{ title: string }>('SELECT title FROM challenges');
    const titleIssue = habitTitleIssue(habit.title, rows.map(row => row.title));
    if (titleIssue) throw new HabitTitleError(titleIssue);
    const id = await insertHabit(tx, habit);
    if (finishOnboarding) await tx.runAsync(SETTING, 'onboarding_complete', 'true');
    return id;
  });
}

export function importChallenge(habit: TransferHabit, title: string, importedOn: string) {
  return writeTransaction(async tx => {
    const names = await tx.getAllAsync<{ title: string }>('SELECT title FROM challenges');
    if (names.some(row => transferTitleKey(row.title) === transferTitleKey(title))) return false;
    const id = await insertHabit(tx, { ...habit, title });
    await tx.runAsync('INSERT INTO challenge_imports(challenge_id,imported_on) VALUES(?,?)', id, importedOn);
    await tx.runAsync(SETTING, 'last_challenge_import', importedOn);
    return true;
  });
}

async function getHabitDates(tx: SQLite.SQLiteDatabase, id: number) {
  const row = await tx.getFirstAsync<{ startDate: string; archive: string }>(
    'SELECT start_date startDate,archive_periods archive FROM challenges WHERE id=?', id,
  );
  if (!row) throw new Error(t('습관을 찾지 못했어요.'));
  return { startDate: row.startDate, archivePeriods: periodsFromRow(row) };
}

async function countPractices(tx: SQLite.SQLiteDatabase, id: number, date: string) {
  const row = await tx.getFirstAsync<{ count: number }>(
    "SELECT count FROM daily_records WHERE challenge_id=? AND date=? AND outcome='success'", id, date,
  );
  return row?.count ?? 0;
}

async function savePracticeCount(tx: SQLite.SQLiteDatabase, id: number, date: string, count: number) {
  if (count === 0) await tx.runAsync("DELETE FROM daily_records WHERE challenge_id=? AND date=? AND outcome='success'", id, date);
  else await tx.runAsync(`${INSERT_RECORD} ON CONFLICT(challenge_id,date) DO UPDATE SET outcome='success',count=excluded.count`, id, date, count);
}

export function changeTodayPractice(id: number, date: string, time: string, change: 1 | -1): Promise<PracticeChange> {
  return writeTransaction(async tx => {
    const habit = await getHabitDates(tx, id);
    if (date !== localDateKey() || !canRecordToday(habit, date)) throw new Error(t('진행 중인 습관의 오늘 기록만 변경할 수 있어요.'));
    const previous = await countPractices(tx, id, date);
    const count = updatePracticeCount(previous, change);
    if (count === previous) return { habitId: id, days: [] };
    await savePracticeCount(tx, id, date, count);
    const result: PracticeChange = { habitId: id, days: [{ date, count }] };
    if (change > 0) {
      const fields = normalizePracticeFields({ date, time, note: '' });
      const entry = await tx.runAsync(INSERT_PRACTICE, id, fields.date, fields.time, fields.note);
      result.entry = { ...fields, id: entry.lastInsertRowId, habitId: id };
    } else {
      const entry = await tx.getFirstAsync<{ id: number }>(
        'SELECT id FROM habit_practice_entries WHERE habit_id=? AND date=? ORDER BY id DESC LIMIT 1', id, date,
      );
      if (entry) {
        await tx.runAsync('DELETE FROM habit_practice_entries WHERE id=?', entry.id);
        result.removedId = entry.id;
      }
    }
    return result;
  });
}

export function editHabitPractice(entryId: number, draft: PracticeFields): Promise<PracticeChange> {
  const fields = normalizePracticeFields(draft);
  return writeTransaction(async tx => {
    const entry = await tx.getFirstAsync<HabitPractice>(`SELECT ${PRACTICE_COLUMNS} FROM habit_practice_entries WHERE id=?`, entryId);
    if (!entry) throw new Error(t('수정할 실천 기록을 찾지 못했어요.'));
    const habit = await getHabitDates(tx, entry.habitId);
    const setting = await tx.getFirstAsync<{ value: string }>('SELECT value FROM app_settings WHERE key=?', DATE_CHANGES_SETTING);
    const used = parseDateChangesUsed(setting?.value);
    const dateChangesUsed = validatePracticeDateMove(entry, fields, habit, localDateKey(), used);
    const days: DayRecord[] = [];
    if (entry.date !== fields.date) {
      const previous = updatePracticeCount(await countPractices(tx, entry.habitId, entry.date), -1);
      const next = updatePracticeCount(await countPractices(tx, entry.habitId, fields.date), 1);
      await savePracticeCount(tx, entry.habitId, entry.date, previous);
      await savePracticeCount(tx, entry.habitId, fields.date, next);
      await tx.runAsync(SETTING, DATE_CHANGES_SETTING, String(dateChangesUsed));
      days.push({ date: entry.date, count: previous }, { date: fields.date, count: next });
    }
    await tx.runAsync('UPDATE habit_practice_entries SET date=?,time=?,note=? WHERE id=?', fields.date, fields.time, fields.note, entryId);
    return { habitId: entry.habitId, days, entry: { ...entry, ...fields }, dateChangesUsed };
  });
}

export function deleteHabitPractice(entryId: number): Promise<PracticeChange> {
  return writeTransaction(async tx => {
    const entry = await tx.getFirstAsync<HabitPractice>(`SELECT ${PRACTICE_COLUMNS} FROM habit_practice_entries WHERE id=?`, entryId);
    if (!entry) throw new Error(t('삭제할 실천 기록을 찾지 못했어요.'));
    const { habitId, date } = entry;
    const count = updatePracticeCount(await countPractices(tx, habitId, date), -1);
    await tx.runAsync('DELETE FROM habit_practice_entries WHERE id=?', entryId);
    await savePracticeCount(tx, habitId, date, count);
    return { habitId, days: [{ date, count }], removedId: entryId };
  });
}

export function setHabitArchived(id: number, archived: boolean) {
  return writeTransaction(async tx => {
    const habit = await getHabitDates(tx, id);
    const periods = nextArchivePeriods(habit, archived, localDateKey());
    if (periods !== habit.archivePeriods) {
      await tx.runAsync('UPDATE challenges SET archive_periods=? WHERE id=?', JSON.stringify(periods), id);
      if (archived) await tx.runAsync(SETTING, 'archive_guide_seen', 'true');
    }
    return periods;
  });
}

export async function setHabitColor(id: number, color: HabitColor) {
  await (await database()).runAsync('UPDATE challenges SET color=? WHERE id=?', color, id);
}

export async function listChallengeReminders(challengeId: number): Promise<ChallengeReminder[]> {
  const rows = await (await database()).getAllAsync<Omit<ChallengeReminder, 'enabled'> & { enabled: number }>(
    'SELECT id,challenge_id challengeId,time,message,enabled FROM challenge_reminders WHERE challenge_id=? ORDER BY time,id', challengeId,
  );
  return rows.map(row => ({ ...row, enabled: Boolean(row.enabled) }));
}

export function addChallengeReminder(challengeId: number, time: string, message: string) {
  return writeTransaction(async tx => {
    await tx.runAsync('INSERT INTO challenge_reminders(challenge_id,time,message,enabled) VALUES(?,?,?,1)', challengeId, time, message.trim());
    await syncReminderSummary(tx, challengeId);
  });
}
export function updateChallengeReminder(id: number, time: string, message: string) {
  return editChallengeReminder(id, tx => tx.runAsync('UPDATE challenge_reminders SET time=?,message=? WHERE id=?', time, message.trim(), id));
}
export function deleteChallengeReminder(id: number) {
  return editChallengeReminder(id, tx => tx.runAsync('DELETE FROM challenge_reminders WHERE id=?', id));
}
export function setReminderEnabled(id: number, enabled: boolean) {
  return editChallengeReminder(id, tx => tx.runAsync('UPDATE challenge_reminders SET enabled=? WHERE id=?', Number(enabled), id));
}
function editChallengeReminder(id: number, edit: (tx: SQLite.SQLiteDatabase) => Promise<unknown>) {
  return writeTransaction(async tx => {
    const reminder = await tx.getFirstAsync<{ challengeId: number }>('SELECT challenge_id challengeId FROM challenge_reminders WHERE id=?', id);
    if (!reminder) return;
    await edit(tx);
    await syncReminderSummary(tx, reminder.challengeId);
  });
}
async function syncReminderSummary(db: SQLite.SQLiteDatabase, id: number | null = null) {
  await db.runAsync(`UPDATE challenges SET (reminder_enabled, reminder_time) = (
    SELECT earliest IS NOT NULL, COALESCE(earliest, '20:00') FROM (
      SELECT MIN(time) AS earliest FROM challenge_reminders WHERE challenge_id=challenges.id AND enabled=1
    )
  ) WHERE id=COALESCE(?,id)`, id);
}

export async function deleteHabit(id: number) { await (await database()).runAsync('DELETE FROM challenges WHERE id=?', id); }

export function seedDemoData(today: string) {
  return writeTransaction(async tx => {
    const existing = await tx.getAllAsync<{ id: number; title: string }>('SELECT id,title FROM challenges');
    const titles = new Set(existing.map(item => item.title));
    const ids = new Set(existing.map(item => item.id));
    for (const { key, ...sample } of demoHabits(today)) {
      const current = await tx.getFirstAsync<{ value: string }>('SELECT value FROM app_settings WHERE key=?', key);
      if (current && ids.has(Number(current.value))) continue;
      const id = await insertHabit(tx, { ...sample, title: uniqueDemoTitle(sample.title, titles) });
      await tx.runAsync(SETTING, key, String(id));
    }
  });
}
