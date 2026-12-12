import * as SQLite from 'expo-sqlite';
import { canEditChallengeDate, type Challenge, type ChallengePlan, type DayRecord } from '../domain/challenge';
import { transferTitleKey, type TransferChallenge } from '../domain/challengeTransfer';
import { DEFAULT_REMINDER_MESSAGE } from '../content/reminders';
import type { OnboardingPlan } from '../content/onboarding';
import { DEFAULT_EVALUATIONS, EVALUATION_COPY_KEY, type Evaluation } from '../content/evaluations';
import { demoChallenges, uniqueDemoTitle } from './demoChallenges';

let pending: Promise<SQLite.SQLiteDatabase> | undefined;
const DATABASE_NAME = 'one-day-one.db';
const SCHEMA_VERSION = 1;

export type ChallengeReminder = { id: number; challengeId: number; time: string; message: string; enabled: boolean };
const COMPLETE_ONBOARDING = "INSERT INTO app_settings(key,value) VALUES('onboarding_complete','true') ON CONFLICT(key) DO UPDATE SET value=excluded.value";

export function database() {
  pending ??= openDatabase().then(async db => {
    try {
      await db.execAsync('PRAGMA journal_mode=WAL');
      await migrateDatabase(db);
      await syncEvaluationCopy(db);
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

async function runInTransaction(db: SQLite.SQLiteDatabase, work: (connection: SQLite.SQLiteDatabase) => Promise<void>) {
  await db.execAsync('BEGIN IMMEDIATE');
  try {
    await work(db);
    await db.execAsync('COMMIT');
  } catch (error) {
    await db.execAsync('ROLLBACK').catch(() => {});
    throw error;
  }
}

async function writeTransaction(work: (connection: SQLite.SQLiteDatabase) => Promise<void>) {
  await database();
  // Foreign keys must be enabled on the transaction connection before BEGIN.
  const db = await openDatabase(true);
  try { await runInTransaction(db, work); }
  finally { await closeDatabase(db); }
}

async function migrateDatabase(db: SQLite.SQLiteDatabase) {
  const version = (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version ?? 0;
  if (version > SCHEMA_VERSION) throw new Error('앱을 업데이트한 뒤 저장된 데이터를 다시 열어 주세요.');
  if (version === SCHEMA_VERSION) return;

  await runInTransaction(db, async tx => {
    await tx.execAsync(`
      CREATE TABLE IF NOT EXISTS challenges(id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT NOT NULL,category TEXT NOT NULL,start_date TEXT NOT NULL,target_days INTEGER NOT NULL DEFAULT 30,status TEXT NOT NULL DEFAULT 'active',reminder_enabled INTEGER NOT NULL DEFAULT 1,reminder_time TEXT NOT NULL DEFAULT '20:00');
      CREATE TABLE IF NOT EXISTS daily_records(challenge_id INTEGER NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,date TEXT NOT NULL,outcome TEXT NOT NULL CHECK(outcome IN ('success','failure')),PRIMARY KEY(challenge_id,date));
      CREATE TABLE IF NOT EXISTS app_settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS dashboard_evaluations(min_rate INTEGER PRIMARY KEY,title TEXT NOT NULL,message TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS challenge_reminders(id INTEGER PRIMARY KEY AUTOINCREMENT,challenge_id INTEGER NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,time TEXT NOT NULL,message TEXT NOT NULL,enabled INTEGER NOT NULL DEFAULT 1);
      CREATE TABLE IF NOT EXISTS challenge_plans(challenge_id INTEGER PRIMARY KEY REFERENCES challenges(id) ON DELETE CASCADE,reason TEXT NOT NULL,response TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS challenge_imports(challenge_id INTEGER PRIMARY KEY REFERENCES challenges(id) ON DELETE CASCADE,imported_on TEXT NOT NULL);
      INSERT OR IGNORE INTO app_settings(key,value)
        SELECT 'last_challenge_import',MAX(imported_on) FROM challenge_imports HAVING COUNT(*) > 0;
      INSERT INTO challenge_reminders(challenge_id,time,message,enabled)
        SELECT c.id,c.reminder_time,'${DEFAULT_REMINDER_MESSAGE}',c.reminder_enabled FROM challenges c
        WHERE NOT EXISTS(SELECT 1 FROM app_settings WHERE key='challenge_reminders_migrated')
        AND NOT EXISTS(SELECT 1 FROM challenge_reminders r WHERE r.challenge_id=c.id);
      INSERT OR IGNORE INTO app_settings(key,value) VALUES('challenge_reminders_migrated','true');
    `);
    await syncReminderSummary(tx);
    if (await tx.getFirstAsync('PRAGMA foreign_key_check')) {
      console.warn('[SQLite] 이전 버전에서 연결된 챌린지가 없는 행을 발견했어요.');
    }
    await tx.execAsync('PRAGMA user_version=1');
  });
}

async function syncEvaluationCopy(db: SQLite.SQLiteDatabase) {
  if (await db.getFirstAsync('SELECT 1 FROM app_settings WHERE key=?', EVALUATION_COPY_KEY)) return;
  await runInTransaction(db, async tx => {
    for (const { minRate, title, message } of DEFAULT_EVALUATIONS) {
      await tx.runAsync('INSERT INTO dashboard_evaluations(min_rate,title,message) VALUES(?,?,?) ON CONFLICT(min_rate) DO UPDATE SET title=excluded.title,message=excluded.message',
        minRate, title, message);
    }
    await tx.runAsync('INSERT OR IGNORE INTO app_settings(key,value) VALUES(?,?)', EVALUATION_COPY_KEY, 'true');
  });
}

export async function getThemePreference() {
  const row = await (await database()).getFirstAsync<{ value: string }>('SELECT value FROM app_settings WHERE key=?', 'theme');
  if (row?.value === 'dark') return true;
  if (row?.value === 'light') return false;
}

export async function setThemePreference(isDark: boolean | undefined) {
  await (await database()).runAsync(
    'INSERT INTO app_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
    'theme', isDark === undefined ? 'system' : isDark ? 'dark' : 'light',
  );
}
export async function listEvaluations(): Promise<Evaluation[]> {
  const db = await database();
  return db.getAllAsync<Evaluation>('SELECT min_rate AS minRate,title,message FROM dashboard_evaluations ORDER BY min_rate');
}

export async function getOnboardingComplete() {
  const db = await database();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM app_settings WHERE key=?', 'onboarding_complete');
  return row?.value === 'true';
}
export async function getOnboardingDraft(): Promise<OnboardingPlan | undefined> {
  const db = await database();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM app_settings WHERE key=?', 'onboarding_draft');
  return row ? JSON.parse(row.value) : undefined;
}
export async function setOnboardingComplete(draft?: OnboardingPlan) {
  const db = await database();
  if (draft) {
    await db.runAsync('INSERT INTO app_settings(key,value) VALUES(?,?),(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
      'onboarding_complete', 'true', 'onboarding_draft', JSON.stringify(draft));
  } else {
    await db.runAsync(COMPLETE_ONBOARDING);
  }
}
export async function getPrimaryChallengeId() {
  const db = await database();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM app_settings WHERE key=?', 'primary_challenge');
  return Number(row?.value) || null;
}
export async function setPrimaryChallengeId(id: number | null, ids: number[]) {
  const db = await database();
  const result = await db.runAsync(`
    INSERT INTO app_settings(key,value)
    SELECT key,value FROM (SELECT 'primary_challenge' AS key, ? AS value UNION ALL SELECT 'challenge_order', ?)
    WHERE ? IS NULL OR EXISTS (SELECT 1 FROM challenges WHERE id=? AND status='active')
    ON CONFLICT(key) DO UPDATE SET value=excluded.value
  `, id === null ? '' : String(id), JSON.stringify(ids), id, id);
  return result.changes > 0;
}
export async function getChallengeOrder(): Promise<number[]> {
  const db = await database();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM app_settings WHERE key=?', 'challenge_order');
  return JSON.parse(row?.value ?? '[]');
}
export async function setChallengeOrder(ids: number[]) {
  const db = await database();
  await db.runAsync('INSERT INTO app_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', 'challenge_order', JSON.stringify(ids));
}
export async function completeChallenge(id: number) {
  const db = await database();
  await db.runAsync("UPDATE challenges SET status='completed' WHERE id=?", id);
}
export async function listAllRecords(): Promise<Record<number, DayRecord[]>> {
  const db = await database();
  const rows = await db.getAllAsync<DayRecord & { challengeId: number }>('SELECT challenge_id challengeId,date,outcome FROM daily_records ORDER BY date');
  const records: Record<number, DayRecord[]> = {};
  for (const { challengeId, date, outcome } of rows) (records[challengeId] ??= []).push({ date, outcome });
  return records;
}
export async function listChallenges(): Promise<Challenge[]> {
  const db = await database();
  type Row = Omit<Challenge, 'plan' | 'importedOn' | 'reminderEnabled'> & { reminderEnabled: number; reason: string | null; response: string | null; importedOn: string | null };
  const rows = await db.getAllAsync<Row>(`
    SELECT c.id,c.title,c.category,c.start_date startDate,c.target_days targetDays,c.status,
      c.reminder_enabled reminderEnabled,c.reminder_time reminderTime,p.reason,p.response,i.imported_on importedOn
    FROM challenges c LEFT JOIN challenge_plans p ON p.challenge_id=c.id
    LEFT JOIN challenge_imports i ON i.challenge_id=c.id ORDER BY c.id
  `);
  return rows.map(({ reason, response, importedOn, ...row }) => ({
    ...row, importedOn: importedOn ?? undefined,
    reminderEnabled: Boolean(row.reminderEnabled), plan: response ? { reason: reason ?? '', response } : undefined,
  }));
}

export async function getLastChallengeExport() {
  const row = await (await database()).getFirstAsync<{ value: string }>("SELECT value FROM app_settings WHERE key='last_challenge_export'");
  return row?.value;
}

export async function setLastChallengeExport(date: string) {
  await (await database()).runAsync("INSERT INTO app_settings(key,value) VALUES('last_challenge_export',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", date);
}

export async function getLastChallengeImport() {
  const row = await (await database()).getFirstAsync<{ value: string }>("SELECT value FROM app_settings WHERE key='last_challenge_import'");
  return row?.value;
}

export async function importChallenge(challenge: TransferChallenge, title: string, importedOn: string) {
  let added = false;
  await writeTransaction(async tx => {
    const names = await tx.getAllAsync<{ title: string }>('SELECT title FROM challenges');
    if (names.some(row => transferTitleKey(row.title) === transferTitleKey(title))) return;

    const { category, startDate, targetDays, status, plan, records, reminders } = challenge;
    const result = await tx.runAsync(
      'INSERT INTO challenges(title,category,start_date,target_days,status) VALUES(?,?,?,?,?)',
      title.trim(), category, startDate, targetDays, status,
    );
    const id = Number(result.lastInsertRowId);
    await tx.runAsync('INSERT INTO challenge_imports(challenge_id,imported_on) VALUES(?,?)', id, importedOn);
    if (plan) await tx.runAsync('INSERT INTO challenge_plans(challenge_id,reason,response) VALUES(?,?,?)', id, plan.reason, plan.response);
    for (const record of records) {
      await tx.runAsync('INSERT INTO daily_records(challenge_id,date,outcome) VALUES(?,?,?)', id, record.date, record.outcome);
    }
    for (const reminder of reminders) {
      await tx.runAsync('INSERT INTO challenge_reminders(challenge_id,time,message,enabled) VALUES(?,?,?,?)',
        id, reminder.time, reminder.message, Number(reminder.enabled));
    }
    await syncReminderSummary(tx, id);
    await tx.runAsync("INSERT INTO app_settings(key,value) VALUES('last_challenge_import',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", importedOn);
    added = true;
  });
  return added;
}
export async function listChallengeReminders(challengeId: number): Promise<ChallengeReminder[]> {
  const db = await database();
  const rows = await db.getAllAsync<any>('SELECT id,challenge_id challengeId,time,message,enabled FROM challenge_reminders WHERE challenge_id=? ORDER BY time,id', challengeId);
  return rows.map(r => ({ ...r, enabled: Boolean(r.enabled) }));
}
export async function createChallenge(title: string, category: string, startDate: string, reminders: { time: string; message: string }[],
  plan?: ChallengePlan, finishOnboarding = false) {
  const normalized = title.trim();
  let id = 0;
  await writeTransaction(async transaction => {
    const duplicate = await transaction.getFirstAsync('SELECT id FROM challenges WHERE lower(trim(title))=lower(trim(?)) LIMIT 1', normalized);
    if (duplicate) throw new Error('이미 사용 중인 챌린지 이름입니다.');
    const result = await transaction.runAsync('INSERT INTO challenges(title,category,start_date) VALUES(?,?,?)', normalized, category, startDate);
    id = Number(result.lastInsertRowId);
    if (plan) await transaction.runAsync('INSERT INTO challenge_plans(challenge_id,reason,response) VALUES(?,?,?)', id, plan.reason, plan.response);
    for (const { time, message } of reminders) await transaction.runAsync('INSERT INTO challenge_reminders(challenge_id,time,message,enabled) VALUES(?,?,?,1)', id, time, message.trim());
    await syncReminderSummary(transaction, id);
    if (finishOnboarding) {
      await transaction.runAsync(COMPLETE_ONBOARDING);
      await transaction.runAsync("DELETE FROM app_settings WHERE key='onboarding_draft'");
    }
  });
  return id;
}
export async function setChallengePlan(id: number, plan?: ChallengePlan) {
  const db = await database();
  if (plan) {
    await db.runAsync(`
      INSERT INTO challenge_plans(challenge_id,reason,response) SELECT id,?,? FROM challenges WHERE id=?
      ON CONFLICT(challenge_id) DO UPDATE SET reason=excluded.reason,response=excluded.response
    `, plan.reason, plan.response, id);
  } else await db.runAsync('DELETE FROM challenge_plans WHERE challenge_id=?', id);
}
export async function addChallengeReminder(challengeId: number, time: string, message: string) {
  await writeTransaction(async tx => {
    await tx.runAsync('INSERT INTO challenge_reminders(challenge_id,time,message,enabled) VALUES(?,?,?,1)', challengeId, time, message.trim());
    await syncReminderSummary(tx, challengeId);
  });
}
export async function updateChallengeReminder(id: number, time: string, message: string) {
  await editChallengeReminder(id, tx => tx.runAsync('UPDATE challenge_reminders SET time=?,message=? WHERE id=?', time, message.trim(), id));
}
export async function deleteChallengeReminder(id: number) {
  await editChallengeReminder(id, tx => tx.runAsync('DELETE FROM challenge_reminders WHERE id=?', id));
}
export async function setReminderEnabled(id: number, enabled: boolean) {
  await editChallengeReminder(id, tx => tx.runAsync('UPDATE challenge_reminders SET enabled=? WHERE id=?', Number(enabled), id));
}
async function editChallengeReminder(id: number, edit: (tx: SQLite.SQLiteDatabase) => Promise<unknown>) {
  await writeTransaction(async tx => {
    const reminder = await tx.getFirstAsync<{ challengeId: number }>('SELECT challenge_id challengeId FROM challenge_reminders WHERE id=?', id);
    if (!reminder) return;
    await edit(tx);
    await syncReminderSummary(tx, reminder.challengeId);
  });
}
async function syncReminderSummary(db: SQLite.SQLiteDatabase, challengeId: number | null = null) {
  await db.runAsync(`
    UPDATE challenges SET (reminder_enabled, reminder_time) = (
      SELECT earliest IS NOT NULL, COALESCE(earliest, '20:00') FROM (
        SELECT MIN(time) AS earliest FROM challenge_reminders WHERE challenge_id=challenges.id AND enabled=1
      )
    ) WHERE id=COALESCE(?,id)
  `, challengeId);
}
export async function listRecords(id: number): Promise<DayRecord[]> {
  const db = await database();
  return db.getAllAsync<DayRecord>('SELECT date,outcome FROM daily_records WHERE challenge_id=? ORDER BY date', id);
}
export async function saveRecord(id: number, date: string, outcome: DayRecord['outcome'] | null) {
  await writeTransaction(async tx => {
    const challenge = await tx.getFirstAsync<Pick<Challenge, 'startDate' | 'targetDays'>>(
      'SELECT start_date AS startDate,target_days AS targetDays FROM challenges WHERE id=?', id,
    );
    if (!challenge || !canEditChallengeDate(challenge, date)) throw new Error('이 날짜의 기록은 변경할 수 없어요.');
    if (outcome === null) await tx.runAsync('DELETE FROM daily_records WHERE challenge_id=? AND date=?', id, date);
    else await tx.runAsync('INSERT INTO daily_records(challenge_id,date,outcome) VALUES(?,?,?) ON CONFLICT(challenge_id,date) DO UPDATE SET outcome=excluded.outcome', id, date, outcome);
  });
}
export async function setTarget(id: number, target: 60 | 90) {
  const db = await database();
  await db.runAsync("UPDATE challenges SET target_days=?,status='active' WHERE id=?", target, id);
}
export async function deleteChallenge(id: number) {
  await writeTransaction(async db => {
    await db.runAsync('DELETE FROM daily_records WHERE challenge_id=?', id);
    await db.runAsync('DELETE FROM challenge_reminders WHERE challenge_id=?', id);
    await db.runAsync('DELETE FROM challenge_plans WHERE challenge_id=?', id);
    await db.runAsync('DELETE FROM challenge_imports WHERE challenge_id=?', id);
    await db.runAsync('DELETE FROM challenges WHERE id=?', id);
  });
}
export async function seedDemoData(today: string) {
  await writeTransaction(async db => {
    const existing = await db.getAllAsync<{ id: number; title: string }>('SELECT id,title FROM challenges');
    const titles = new Set(existing.map(item => item.title));
    const ids = new Set(existing.map(item => item.id));
    for (const sample of demoChallenges(today)) {
      const current = await db.getFirstAsync<{ value: string }>('SELECT value FROM app_settings WHERE key=?', sample.key);
      if (current && ids.has(Number(current.value))) continue;
      const result = await db.runAsync(
        "INSERT INTO challenges(title,category,start_date,target_days,status,reminder_enabled,reminder_time) VALUES(?,?,?,?,?,0,'20:00')",
        uniqueDemoTitle(sample.title, titles), '테스트', sample.startDate, sample.targetDays, sample.status,
      );
      const id = Number(result.lastInsertRowId);
      for (const { date, outcome } of sample.records) {
        await db.runAsync('INSERT INTO daily_records(challenge_id,date,outcome) VALUES(?,?,?)', id, date, outcome);
      }
      await db.runAsync('INSERT INTO app_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
        sample.key, String(id));
    }
  });
}
