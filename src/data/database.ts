import * as SQLite from 'expo-sqlite';
import type { Challenge, DayRecord } from '../domain/challenge';
import { DEFAULT_REMINDER_MESSAGE } from '../content/reminders';

let pending: Promise<SQLite.SQLiteDatabase> | undefined;

export type ChallengeReminder = { id: number; challengeId: number; time: string; message: string; enabled: boolean };

export function database() {
  pending ??= SQLite.openDatabaseAsync('one-day-one.db').then(async db => {
    await db.execAsync(`
      PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS challenges(id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT NOT NULL,category TEXT NOT NULL,start_date TEXT NOT NULL,target_days INTEGER NOT NULL DEFAULT 30,status TEXT NOT NULL DEFAULT 'active',reminder_enabled INTEGER NOT NULL DEFAULT 1,reminder_time TEXT NOT NULL DEFAULT '20:00');
      CREATE TABLE IF NOT EXISTS daily_records(challenge_id INTEGER NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,date TEXT NOT NULL,outcome TEXT NOT NULL CHECK(outcome IN ('success','failure')),PRIMARY KEY(challenge_id,date));
      CREATE TABLE IF NOT EXISTS app_settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS challenge_reminders(id INTEGER PRIMARY KEY AUTOINCREMENT,challenge_id INTEGER NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,time TEXT NOT NULL,message TEXT NOT NULL,enabled INTEGER NOT NULL DEFAULT 1);
      INSERT INTO challenge_reminders(challenge_id,time,message,enabled)
        SELECT c.id,c.reminder_time,'${DEFAULT_REMINDER_MESSAGE}',c.reminder_enabled FROM challenges c
        WHERE NOT EXISTS(SELECT 1 FROM app_settings WHERE key='challenge_reminders_migrated')
        AND NOT EXISTS(SELECT 1 FROM challenge_reminders r WHERE r.challenge_id=c.id);
      INSERT OR IGNORE INTO app_settings(key,value) VALUES('challenge_reminders_migrated','true');
    `);
    return db;
  });
  return pending;
}

export async function getOnboardingComplete() {
  const db = await database();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM app_settings WHERE key=?', 'onboarding_complete');
  return row?.value === 'true';
}
export async function setOnboardingComplete() {
  const db = await database();
  await db.runAsync('INSERT INTO app_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', 'onboarding_complete', 'true');
}
export async function getPrimaryChallengeId() {
  const db = await database();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM app_settings WHERE key=?', 'primary_challenge');
  return row ? Number(row.value) : null;
}
export async function setPrimaryChallengeId(id: number) {
  const db = await database();
  await db.runAsync('INSERT INTO app_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', 'primary_challenge', String(id));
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
  const rows = await db.getAllAsync<any>('SELECT id,title,category,start_date startDate,target_days targetDays,status,reminder_enabled reminderEnabled,reminder_time reminderTime FROM challenges ORDER BY id ASC');
  return rows.map(r => ({ ...r, reminderEnabled: Boolean(r.reminderEnabled) }));
}
export async function listChallengeReminders(challengeId: number): Promise<ChallengeReminder[]> {
  const db = await database();
  const rows = await db.getAllAsync<any>('SELECT id,challenge_id challengeId,time,message,enabled FROM challenge_reminders WHERE challenge_id=? ORDER BY time,id', challengeId);
  return rows.map(r => ({ ...r, enabled: Boolean(r.enabled) }));
}
export async function createChallenge(title: string, category: string, startDate: string, reminders: { time: string; message: string }[]) {
  const db = await database();
  const normalized = title.trim();
  const duplicate = await db.getFirstAsync<{ id: number }>('SELECT id FROM challenges WHERE lower(trim(title))=lower(trim(?)) LIMIT 1', normalized);
  if (duplicate) throw new Error('이미 사용 중인 챌린지 이름입니다.');
  let id = 0;
  await db.withTransactionAsync(async () => {
    const result = await db.runAsync('INSERT INTO challenges(title,category,start_date,reminder_enabled,reminder_time) VALUES(?,?,?,?,?)', normalized, category, startDate, Number(reminders.length > 0), reminders[0]?.time ?? '20:00');
    id = Number(result.lastInsertRowId);
    for (const { time, message } of reminders) await db.runAsync('INSERT INTO challenge_reminders(challenge_id,time,message,enabled) VALUES(?,?,?,1)', id, time, message.trim());
  });
  return id;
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
export async function saveRecord(id: number, date: string, outcome: DayRecord['outcome']) {
  const db = await database();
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
    await db.runAsync('DELETE FROM challenges WHERE id=?', id);
  });
}
export async function seedDemoData(today: string) {
  const db = await database();
  for (const [name, category, days, target] of [['테스트 · 금연', '금연', 42, 60], ['테스트 · 카페인 프리', '카페인 프리', 68, 90], ['테스트 · 걷기', '습관 형성', 17, 30]] as const) {
    const row = await db.getFirstAsync<{ id: number }>('SELECT id FROM challenges WHERE title=? LIMIT 1', name);
    let id: number;
    if (row) {
      id = row.id;
      await db.runAsync('UPDATE challenges SET start_date=?,target_days=?,status=\'active\' WHERE id=?', shiftDate(today, -days), target, id);
    } else {
      const result = await db.runAsync('INSERT INTO challenges(title,category,start_date,target_days,status,reminder_enabled,reminder_time) VALUES(?,?,?,?,\'active\',0,\'20:00\')', name, category, shiftDate(today, -days), target);
      id = Number(result.lastInsertRowId);
    }
    for (let d = 0; d < days; d++) {
      if (d % 11 === 4 || d % 13 === 7) continue;
      const date = shiftDate(today, d - days);
      const existing = await db.getFirstAsync<{ outcome: string }>('SELECT outcome FROM daily_records WHERE challenge_id=? AND date=?', id, date);
      if (existing) continue;
      await db.runAsync('INSERT INTO daily_records(challenge_id,date,outcome) VALUES(?,?,?)', id, date, d % 9 === 5 ? 'failure' : 'success');
    }
  }
}
function shiftDate(key: string, offset: number) {
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d + offset, 12);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
