export { DEFAULT_REMINDER_MESSAGE } from '../content/reminders';
import type { ReminderPermission } from './reminderPermission';
import type { ReminderScheduleFailure } from './reminderSchedule';

export async function getReminderPermission(): Promise<ReminderPermission> { return 'unsupported'; }
export async function openReminderPermission(): Promise<ReminderPermission> { return 'unsupported'; }
export async function listScheduledReminderIds(): Promise<Set<number>> { return new Set(); }

export async function reconcileReminderSchedule(): Promise<ReminderScheduleFailure[]> { return []; }
