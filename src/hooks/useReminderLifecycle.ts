import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { localDateKey } from '../domain/challenge';
import { getReminderPermission, openReminderPermission, reconcileReminderSchedule } from '../services/reminders';
import type { ReminderPermission } from '../services/reminderPermission';
import type { ReminderScheduleFailure } from '../services/reminderSchedule';

export function useReminderLifecycle() {
  const [permission, setPermission] = useState<ReminderPermission>('checking');
  const [reminderSyncFailed, setReminderSyncFailed] = useState(false);
  const [reminderScheduleFailures, setReminderScheduleFailures] = useState<ReminderScheduleFailure[]>([]);
  const [today, setToday] = useState(localDateKey);
  const permissionRequest = useRef(0);

  const syncReminders = useCallback(async () => {
    try {
      const failures = await reconcileReminderSchedule();
      setReminderScheduleFailures(failures);
      setReminderSyncFailed(failures.length > 0);
      return failures.length === 0;
    } catch {
      setReminderSyncFailed(true);
      return false;
    }
  }, []);

  const refreshPermission = useCallback(async (request = false): Promise<ReminderPermission> => {
    const generation = ++permissionRequest.current;
    try {
      const value = await (request ? openReminderPermission() : getReminderPermission());
      if (generation === permissionRequest.current) setPermission(value);
      if (request && value === 'granted') void syncReminders();
      return value;
    } catch {
      if (generation === permissionRequest.current) setPermission('error');
      return 'error';
    }
  }, [syncReminders]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const updateDate = () => {
      clearTimeout(timer);
      const now = new Date();
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      setToday(localDateKey(now));
      timer = setTimeout(updateDate, Math.min(60_000, midnight.getTime() - now.getTime() + 50));
    };
    updateDate();
    void refreshPermission();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') { updateDate(); void refreshPermission(); void syncReminders(); }
      else clearTimeout(timer);
    });
    return () => { subscription.remove(); clearTimeout(timer); };
  }, [refreshPermission, syncReminders]);

  return { today, setToday, permission, reminderSyncFailed, reminderScheduleFailures, refreshPermission, syncReminders };
}
