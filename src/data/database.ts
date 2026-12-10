import * as SQLite from 'expo-sqlite';
import type { Challenge, ChallengePlan, DayRecord } from '../domain/challenge';
import { transferTitleKey, type TransferChallenge } from '../domain/challengeTransfer';
import { DEFAULT_REMINDER_MESSAGE } from '../content/reminders';
import type { OnboardingPlan } from '../content/onboarding';
import { DEFAULT_EVALUATIONS, EVALUATION_COPY_KEY, type Evaluation } from '../content/evaluations';
import { demoChallenges, uniqueDemoTitle } from './demoChallenges';

let pending: Promise<SQLite.SQLiteDatabase> | undefined;

export type ChallengeReminder = { id: number; challengeId: number; time: string; message: string; enabled: boolean };
const COMPLETE_ONBOARDING = "INSERT INTO app_settings(key,value) VALUES('onboarding_complete','true') ON CONFLICT(key) DO UPDATE SET value=excluded.value";

export function database() {
  pending ??= SQLite.openDatabaseAsync('one-day-one.db').then(async db => {
    await db.execAsync(`
      PRAGMA journal_mode=WAL;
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
    const copyUpdated = await db.getFirstAsync('SELECT 1 FROM app_settings WHERE key=?', EVALUATION_COPY_KEY);
    if (!copyUpdated) {
      for (const { minRate, title, message } of DEFAULT_EVALUATIONS) {
        await db.runAsync('INSERT INTO dashboard_evaluations(min_rate,title,message) VALUES(?,?,?) ON CONFLICT(min_rate) DO UPDATE SET title=excluded.title,message=excluded.message',
          minRate, title, message);
      }
      await db.runAsync('INSERT OR IGNORE INTO app_settings(key,value) VALUES(?,?)', EVALUATION_COPY_KEY, 'true');
    }
    return db;
  }).catch(error => {
    pending = undefined;
    throw error;
  });
  return pending;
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
  const db = await database();
  let added = false;
  await db.withExclusiveTransactionAsync(async tx => {
    const names = await tx.getAllAsync<{ title: string }>('SELECT title FROM challenges');
    if (names.some(row => transferTitleKey(row.title) === transferTitleKey(title))) return;

    const { category, startDate, targetDays, status, plan, records, reminders } = challenge;
    const enabled = reminders.filter(item => item.enabled).sort((a, b) => a.time.localeCompare(b.time))[0];
    const result = await tx.runAsync(
      'INSERT INTO challenges(title,category,start_date,target_days,status,reminder_enabled,reminder_time) VALUES(?,?,?,?,?,?,?)',
      title.trim(), category, startDate, targetDays, status, Number(Boolean(enabled)), enabled?.time ?? '20:00',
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
  const db = await database();
  const normalized = title.trim();
  let id = 0;
  await db.withExclusiveTransactionAsync(async transaction => {
    const duplicate = await transaction.getFirstAsync('SELECT id FROM challenges WHERE lower(trim(title))=lower(trim(?)) LIMIT 1', normalized);
    if (duplicate) throw new Error('이미 사용 중인 챌린지 이름입니다.');
    const result = await transaction.runAsync('INSERT INTO challenges(title,category,start_date,reminder_enabled,reminder_time) VALUES(?,?,?,?,?)', normalized, category, startDate, Number(reminders.length > 0), reminders[0]?.time ?? '20:00');
    id = Number(result.lastInsertRowId);
    if (plan) await transaction.runAsync('INSERT INTO challenge_plans(challenge_id,reason,response) VALUES(?,?,?)', id, plan.reason, plan.response);
    for (const { time, message } of reminders) await transaction.runAsync('INSERT INTO challenge_reminders(challenge_id,time,message,enabled) VALUES(?,?,?,1)', id, time, message.trim());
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
  const db = await database();
  await db.runAsync('INSERT INTO challenge_reminders(challenge_id,time,message,enabled) VALUES(?,?,?,1)', challengeId, time, message.trim());
  await db.runAsync('UPDATE challenges SET reminder_enabled=1,reminder_time=? WHERE id=?', time, challengeId);
}
export async function updateChallengeReminder(id: number, time: string, message: string) {
  const db = await database();
  await db.runAsync('UPDATE challenge_reminders SET time=?,message=? WHERE id=?', time, message.trim(), id);
  const reminder = await db.getFirstAsync<{ challengeId: number }>('SELECT challenge_id challengeId FROM challenge_reminders WHERE id=?', id);
  if (reminder) {
    await syncReminderSummary(db, reminder.challengeId);
  }
}
export async function deleteChallengeReminder(id: number) {
  const db = await database();
  const reminder = await db.getFirstAsync<{ challengeId: number }>('SELECT challenge_id challengeId FROM challenge_reminders WHERE id=?', id);
  await db.runAsync('DELETE FROM challenge_reminders WHERE id=?', id);
  if (reminder) await syncReminderSummary(db, reminder.challengeId);
}
export async function setReminderEnabled(id: number, enabled: boolean) {
  const db = await database();
  await db.runAsync('UPDATE challenge_reminders SET enabled=? WHERE id=?', Number(enabled), id);
  const reminder = await db.getFirstAsync<{ challengeId: number }>('SELECT challenge_id challengeId FROM challenge_reminders WHERE id=?', id);
  if (reminder) await syncReminderSummary(db, reminder.challengeId);
}
async function syncReminderSummary(db: SQLite.SQLiteDatabase, challengeId: number) {
  const first = await db.getFirstAsync<{ time: string }>('SELECT time FROM challenge_reminders WHERE challenge_id=? AND enabled=1 ORDER BY time,id LIMIT 1', challengeId);
  await db.runAsync('UPDATE challenges SET reminder_enabled=?,reminder_time=? WHERE id=?', Number(Boolean(first)), first?.time ?? '20:00', challengeId);
}
export async function listRecords(id: number): Promise<DayRecord[]> {
  const db = await database();
  return db.getAllAsync<DayRecord>('SELECT date,outcome FROM daily_records WHERE challenge_id=? ORDER BY date', id);
}
export async function saveRecord(id: number, date: string, outcome: DayRecord['outcome'] | null) {
  const db = await database();
  if (outcome === null) {
    await db.runAsync('DELETE FROM daily_records WHERE challenge_id=? AND date=?', id, date);
    return;
  }
  await db.runAsync('INSERT INTO daily_records(challenge_id,date,outcome) VALUES(?,?,?) ON CONFLICT(challenge_id,date) DO UPDATE SET outcome=excluded.outcome', id, date, outcome);
}
export async function setTarget(id: number, target: 60 | 90) {
  const db = await database();
  await db.runAsync("UPDATE challenges SET target_days=?,status='active' WHERE id=?", target, id);
}
export async function deleteChallenge(id: number) {
  const db = await database();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM daily_records WHERE challenge_id=?', id);
    await db.runAsync('DELETE FROM challenge_reminders WHERE challenge_id=?', id);
    await db.runAsync('DELETE FROM challenge_plans WHERE challenge_id=?', id);
    await db.runAsync('DELETE FROM challenge_imports WHERE challenge_id=?', id);
    await db.runAsync('DELETE FROM challenges WHERE id=?', id);
  });
}
export async function seedDemoData(today: string) {
  const db = await database();
  await db.withTransactionAsync(async () => {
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
