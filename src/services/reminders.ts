import * as Notifications from 'expo-notifications';
import { isRunningInExpoGo } from 'expo';
import { Linking, Platform } from 'react-native';
import type { ReminderPermission } from './reminderPermission';
export { DEFAULT_REMINDER_MESSAGE } from '../content/reminders';

const CHANNEL_ID = 'challenge-reminders';

function usesCustomChannel() {
 // Expo Go SDK 58 can reject both channel reads and writes on Android (#53907).
 return Platform.OS === 'android' && !isRunningInExpoGo();
}

async function ensureChannel() {
 if (!usesCustomChannel()) return undefined;
 await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
   name: '챌린지 알림', importance: Notifications.AndroidImportance.DEFAULT,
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
 const notifications = await Notifications.getAllScheduledNotificationsAsync();
 return new Set(notifications.flatMap(item => {
   const id = item.content.data?.reminderId;
   return typeof id === 'number' ? [id] : [];
 }));
}
export async function scheduleDailyReminder(challengeId: number, reminderId: number, title: string, time: string, message: string) {
 if (await getReminderPermission() !== 'granted') return false;
 const channelId = await ensureChannel();
 await cancelReminderNotification(reminderId);
 const [hour, minute] = time.split(':').map(Number);
 await Notifications.scheduleNotificationAsync({
   content: { title: `${title} 챌린지`, body: message, data: { challengeId, reminderId } },
   trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, ...(channelId ? { channelId } : {}) },
 });
 return true;
}

export async function cancelReminderNotification(reminderId:number,title?:string){const scheduled=await Notifications.getAllScheduledNotificationsAsync();for(const item of scheduled){const matchesReminder=item.content.data?.reminderId===reminderId;const legacyMatch=!!title&&item.content.data?.reminderId===undefined&&item.content.title===`${title} 챌린지`;if(matchesReminder||legacyMatch)await Notifications.cancelScheduledNotificationAsync(item.identifier)}}

export async function cancelChallengeReminders(challengeId:number,title?:string){const scheduled=await Notifications.getAllScheduledNotificationsAsync();for(const item of scheduled){if(item.content.data?.challengeId===challengeId||(title&&item.content.title===`${title} 챌린지`))await Notifications.cancelScheduledNotificationAsync(item.identifier)}}
