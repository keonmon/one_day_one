import { t } from '../i18n';
import { displayReminderMessage } from '../content/reminders';
import * as Notifications from 'expo-notifications';
import { isRunningInExpoGo } from 'expo';
import { Linking, Platform } from 'react-native';
import { listChallengeReminders, listHabits } from '../data/database';
import { addDays, isArchived, isPausedOn, localDateKey } from '../domain/challenge';
import type { ReminderPermission } from './reminderPermission';
import type { ReminderScheduleFailure } from './reminderSchedule';
export { DEFAULT_REMINDER_MESSAGE } from '../content/reminders';

const CHANNEL_ID = 'challenge-reminders';
const REMINDER_PREFIX = 'challenge-reminder-';
let reminderQueue = Promise.resolve();

function usesCustomChannel() {
 // Expo Go SDK 58 can reject both channel reads and writes on Android (#53907).
 return Platform.OS === 'android' && !isRunningInExpoGo();
}

async function ensureChannel() {
 if (!usesCustomChannel()) return undefined;
 await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
   name: t('습관 알림'), importance: Notifications.AndroidImportance.DEFAULT,
 });
 return CHANNEL_ID;
}
export async function getReminderPermission(): Promise<ReminderPermission> {
 const permission = await Notifications.getPermissionsAsync().catch(error => {
   console.warn('[알림] OS 알림 권한 조회 실패 (getPermissionsAsync)', error);
   throw error;
 });
 const allowed = (permission.granted && permission.status !== 'denied') ||
   permission.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
 if (!allowed) return permission.canAskAgain ? 'requestable' : 'blocked';
 if (usesCustomChannel()) {
   const channel = await Notifications.getNotificationChannelAsync(CHANNEL_ID).catch(error => {
     console.warn('[알림] Android 알림 채널 조회 실패 (getNotificationChannelAsync)', error);
     throw error;
   });
   if (channel?.importance === Notifications.AndroidImportance.NONE) return 'blocked';
 }
 return 'granted';
}
export async function openReminderPermission() {
 const state = await getReminderPermission();
 if (state === 'blocked') await Linking.openSettings();
 else if (state === 'requestable') {
   await ensureChannel();
   await Notifications.requestPermissionsAsync();
 }
 return getReminderPermission();
}
export async function listScheduledReminderIds() {
 await reminderQueue;
 const notifications = await Notifications.getAllScheduledNotificationsAsync();
 return new Set(notifications.flatMap(item => {
   const id = item.content.data?.reminderId;
   return typeof id === 'number' ? [id] : [];
 }));
}
export function reconcileReminderSchedule() {
 const request = reminderQueue.then(syncReminderSchedule);
 reminderQueue = request.then(() => {}, () => {});
 return request;
}

async function syncReminderSchedule(): Promise<ReminderScheduleFailure[]> {
 const [habits, scheduled] = await Promise.all([listHabits(), Notifications.getAllScheduledNotificationsAsync()]);
 const titles = new Set(habits.flatMap(habit => [`${habit.title} 습관`, `${habit.title} 챌린지`, t('{0} 습관', habit.title)]));
 const managed = scheduled.filter(item => item.identifier.startsWith(REMINDER_PREFIX)
   || typeof item.content.data?.challengeId === 'number'
   || typeof item.content.data?.reminderId === 'number'
   || (item.content.title !== null && titles.has(item.content.title)));
 const remainingSlots = Math.max(0, (Platform.OS === 'ios' ? 60 : 400) - (scheduled.length - managed.length));
 const now = new Date();
 const today = localDateKey(now);
 const end = addDays(today, 89);
 const candidates = await Promise.all(habits.map(async habit => {
   if (isArchived(habit) || habit.startDate > end) return [];
   const reminders = await listChallengeReminders(habit.id);
   const firstDay = habit.startDate > today ? habit.startDate : today;
   return reminders.filter(row => row.enabled).flatMap(row => {
     const slots: (ReminderScheduleFailure & { identifier: string; timestamp: number; content: Notifications.NotificationContentInput })[] = [];
     const [hour, minute] = row.time.split(':').map(Number);
     for (let day = firstDay; day <= end; day = addDays(day, 1)) {
       if (isPausedOn(habit, day)) continue;
       const [year, month, date] = day.split('-').map(Number);
       const timestamp = new Date(year, month - 1, date, hour, minute).getTime();
       if (timestamp > now.getTime()) {
         slots.push({
           identifier: `${REMINDER_PREFIX}${row.id}-${timestamp}`,
           timestamp,
           date: day,
           time: row.time,
           reminderId: row.id,
           content: { title: t('{0} 습관', habit.title), body: displayReminderMessage(row.message), data: { challengeId: habit.id, reminderId: row.id } },
         });
       }
     }
     return slots;
   });
 }));
 const desired = candidates.flat().sort((a, b) => a.timestamp - b.timestamp).slice(0, remainingSlots);
 const desiredById = new Map(desired.map(slot => [slot.identifier, slot]));
 const kept = new Set<string>();
 let cleanUpFailed = false;
 for (const item of managed) {
   const slot = desiredById.get(item.identifier);
   if (slot && item.content.title === slot.content.title && item.content.body === slot.content.body) {
     kept.add(item.identifier);
   } else {
     try { await Notifications.cancelScheduledNotificationAsync(item.identifier); }
     catch { cleanUpFailed = true; }
   }
 }

 if (cleanUpFailed) throw new Error(t('기존 알림을 정리하지 못했어요.'));
 const missing = desired.filter(slot => !kept.has(slot.identifier));
 if (missing.length === 0 || await getReminderPermission() !== 'granted') return [];
 const channelId = await ensureChannel();
 const failures: ReminderScheduleFailure[] = [];
 for (const { identifier, content, timestamp, reminderId, date, time } of missing) {
   if (timestamp <= Date.now()) continue;
   try {
     await Notifications.scheduleNotificationAsync({
       identifier, content,
       trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: timestamp, ...(channelId ? { channelId } : {}) },
     });
   } catch {
     failures.push({ reminderId, date, time });
   }
 }
 return failures;
}
