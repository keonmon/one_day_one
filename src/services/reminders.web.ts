export { DEFAULT_REMINDER_MESSAGE } from '../content/reminders';
import type { ReminderPermission } from './reminderPermission';

export async function getReminderPermission(): Promise<ReminderPermission> { return 'unsupported'; }
export async function openReminderPermission(): Promise<ReminderPermission> { return 'unsupported'; }
export async function listScheduledReminderIds(): Promise<Set<number>> { return new Set(); }

export async function scheduleDailyReminder() {
  // Browser previews cannot schedule native device notifications.
  return false;
}

export async function cancelReminderNotification() {}

export async function cancelChallengeReminders() {}
