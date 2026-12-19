import { t } from '../i18n';

// The original default is kept as a stable stored value for existing records and exports.
export const DEFAULT_REMINDER_MESSAGE = '오늘의 습관을 해볼 시간이에요.';
export function displayReminderMessage(message: string) {
  return message === DEFAULT_REMINDER_MESSAGE ? t(DEFAULT_REMINDER_MESSAGE) : message;
}
export function storedReminderMessage(message: string) {
  return message === t(DEFAULT_REMINDER_MESSAGE) ? DEFAULT_REMINDER_MESSAGE : message;
}
