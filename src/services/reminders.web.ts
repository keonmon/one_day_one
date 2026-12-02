export { DEFAULT_REMINDER_MESSAGE } from '../content/reminders';

export async function scheduleDailyReminder() {
  // Browser previews cannot schedule native device notifications.
  return false;
}

export async function cancelReminderNotification() {}

export async function cancelChallengeReminders() {}
