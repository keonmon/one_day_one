import * as Notifications from 'expo-notifications';
export { DEFAULT_REMINDER_MESSAGE } from '../content/reminders';

async function ensurePermission(){const current=await Notifications.getPermissionsAsync();const permission=current.granted?current:await Notifications.requestPermissionsAsync();return permission.granted}

export async function scheduleDailyReminder(challengeId:number,reminderId:number,title:string,time:string,message:string){if(!await ensurePermission())return false;await cancelReminderNotification(reminderId);const[hour,minute]=time.split(':').map(Number);await Notifications.scheduleNotificationAsync({content:{title:`${title} 챌린지`,body:message,data:{challengeId,reminderId}},trigger:{type:Notifications.SchedulableTriggerInputTypes.DAILY,hour,minute}});return true}

export async function cancelReminderNotification(reminderId:number,title?:string){const scheduled=await Notifications.getAllScheduledNotificationsAsync();for(const item of scheduled){const matchesReminder=item.content.data?.reminderId===reminderId;const legacyMatch=!!title&&item.content.data?.reminderId===undefined&&item.content.title===`${title} 챌린지`;if(matchesReminder||legacyMatch)await Notifications.cancelScheduledNotificationAsync(item.identifier)}}

export async function cancelChallengeReminders(challengeId:number,title?:string){const scheduled=await Notifications.getAllScheduledNotificationsAsync();for(const item of scheduled){if(item.content.data?.challengeId===challengeId||(title&&item.content.title===`${title} 챌린지`))await Notifications.cancelScheduledNotificationAsync(item.identifier)}}
