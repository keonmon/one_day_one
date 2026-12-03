import type { Challenge, DayRecord } from '../domain/challenge';

export type ChallengeReminder = {
  id: number;
  challengeId: number;
  time: string;
  message: string;
  enabled: boolean;
};

type WebStore = {
  challenges: Challenge[];
  records: Record<number, DayRecord[]>;
  reminders: ChallengeReminder[];
  settings: Record<string, string>;
  nextChallengeId: number;
  nextReminderId: number;
};

const STORAGE_KEY = `one-day-one.web-preview.${process.env.EXPO_PUBLIC_PREVIEW_ID || 'local'}.v1`;
const emptyStore = (): WebStore => ({
  challenges: [],
  records: {},
  reminders: [],
  settings: {},
  nextChallengeId: 1,
  nextReminderId: 1,
});

let state: WebStore | undefined;

function store(): WebStore {
  if (!state) {
    try {
      const saved = typeof localStorage === 'undefined' ? null : localStorage.getItem(STORAGE_KEY);
      state = saved ? { ...emptyStore(), ...JSON.parse(saved) } : emptyStore();
    } catch {
      state = emptyStore();
    }
  }
  return state!;
}

function persist() {
  if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, JSON.stringify(store()));
}

export async function getOnboardingComplete() {
  return store().settings.onboarding_complete === 'true';
}

export async function setOnboardingComplete() {
  store().settings.onboarding_complete = 'true';
  persist();
}
export async function getPrimaryChallengeId() {
  return Number(store().settings.primary_challenge) || null;
}
export async function setPrimaryChallengeId(id: number) {
  store().settings.primary_challenge = String(id);
  persist();
}
export async function listAllRecords(): Promise<Record<number, DayRecord[]>> {
  return Object.fromEntries(Object.entries(store().records).map(([id, rows]) => [id, rows.map(row => ({ ...row }))]));
}

export async function listChallenges(): Promise<Challenge[]> {
  return [...store().challenges].sort((a, b) => a.id - b.id);
}

export async function listChallengeReminders(challengeId: number): Promise<ChallengeReminder[]> {
  return store().reminders
    .filter(reminder => reminder.challengeId === challengeId)
    .sort((a, b) => a.time.localeCompare(b.time) || a.id - b.id);
}

export async function createChallenge(title: string, category: string, startDate: string, reminders: { time: string; message: string }[]) {
  const data = store();
  const normalized = title.trim();
  if (data.challenges.some(challenge => challenge.title.trim().toLocaleLowerCase() === normalized.toLocaleLowerCase())) {
    throw new Error('이미 사용 중인 챌린지 이름입니다.');
  }

  const id = data.nextChallengeId++;
  data.challenges.push({
    id,
    title: normalized,
    category,
    startDate,
    targetDays: 30,
    status: 'active',
    reminderEnabled: reminders.length > 0,
    reminderTime: reminders[0]?.time ?? '20:00',
  });
  for (const { time, message } of reminders) {
    data.reminders.push({
      id: data.nextReminderId++,
      challengeId: id,
      time,
      message: message.trim(),
      enabled: true,
    });
  }
  persist();
  return id;
}

export async function addChallengeReminder(challengeId: number, time: string, message: string) {
  const data = store();
  data.reminders.push({ id: data.nextReminderId++, challengeId, time, message: message.trim(), enabled: true });
  const challenge = data.challenges.find(item => item.id === challengeId);
  if (challenge) {
    challenge.reminderEnabled = true;
    challenge.reminderTime = time;
  }
  persist();
}

export async function updateChallengeReminder(id: number, time: string, message: string) {
  const data = store();
  const reminder = data.reminders.find(item => item.id === id);
  if (!reminder) return;
  reminder.time = time;
  reminder.message = message.trim();
  updateChallengeReminderSummary(data, reminder.challengeId);
  persist();
}
export async function setReminderEnabled(id: number, enabled: boolean) {
  const data = store();
  const reminder = data.reminders.find(item => item.id === id);
  if (!reminder) return;
  reminder.enabled = enabled;
  updateChallengeReminderSummary(data, reminder.challengeId);
  persist();
}

export async function deleteChallengeReminder(id: number) {
  const data = store();
  const reminder = data.reminders.find(item => item.id === id);
  data.reminders = data.reminders.filter(item => item.id !== id);
  if (reminder) updateChallengeReminderSummary(data, reminder.challengeId);
  persist();
}

export async function listRecords(challengeId: number): Promise<DayRecord[]> {
  return [...(store().records[challengeId] || [])].sort((a, b) => a.date.localeCompare(b.date));
}

export async function saveRecord(challengeId: number, date: string, outcome: DayRecord['outcome']) {
  const data = store();
  const records = (data.records[challengeId] ||= []);
  const existing = records.find(record => record.date === date);
  if (existing) existing.outcome = outcome;
  else records.push({ date, outcome });
  persist();
}

export async function setTarget(challengeId: number, target: 60 | 90) {
  const challenge = store().challenges.find(item => item.id === challengeId);
  if (challenge) {
    challenge.targetDays = target;
    challenge.status = 'active';
    persist();
  }
}

export async function deleteChallenge(challengeId: number) {
  const data = store();
  data.challenges = data.challenges.filter(item => item.id !== challengeId);
  data.reminders = data.reminders.filter(item => item.challengeId !== challengeId);
  delete data.records[challengeId];
  persist();
}

export async function seedDemoData(today: string) {
  const data = store();
  const samples = [
    ['테스트 · 금연', '금연', 42, 60],
    ['테스트 · 카페인 프리', '카페인 프리', 68, 90],
    ['테스트 · 걷기', '습관 형성', 17, 30],
  ] as const;

  for (const [title, category, days, targetDays] of samples) {
    let challenge = data.challenges.find(item => item.title === title);
    if (!challenge) {
      challenge = {
        id: data.nextChallengeId++,
        title,
        category,
        startDate: shiftDate(today, -days),
        targetDays,
        status: 'active',
        reminderEnabled: false,
        reminderTime: '20:00',
      };
      data.challenges.push(challenge);
    } else {
      challenge.startDate = shiftDate(today, -days);
      challenge.targetDays = targetDays;
      challenge.status = 'active';
    }

    const records = (data.records[challenge.id] ||= []);
    for (let day = 0; day < days; day++) {
      if (day % 11 === 4 || day % 13 === 7) continue;
      const date = shiftDate(today, day - days);
      if (!records.some(record => record.date === date)) {
        records.push({ date, outcome: day % 9 === 5 ? 'failure' : 'success' });
      }
    }
  }
  persist();
}

function updateChallengeReminderSummary(data: WebStore, challengeId: number) {
  const challenge = data.challenges.find(item => item.id === challengeId);
  if (!challenge) return;
  const first = data.reminders
    .filter(reminder => reminder.challengeId === challengeId && reminder.enabled)
    .sort((a, b) => a.time.localeCompare(b.time) || a.id - b.id)[0];
  challenge.reminderEnabled = Boolean(first);
  challenge.reminderTime = first?.time || '20:00';
}

function shiftDate(key: string, offset: number) {
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(year, month - 1, day + offset, 12);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
