import { applyRecordOutcome, type Challenge, type ChallengePlan, type DayRecord } from '../domain/challenge';
import { transferTitleKey, type TransferChallenge } from '../domain/challengeTransfer';
import type { OnboardingPlan } from '../content/onboarding';
import { DEFAULT_EVALUATIONS, EVALUATION_COPY_KEY, type Evaluation } from '../content/evaluations';
import { demoChallenges, uniqueDemoTitle } from './demoChallenges';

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
  evaluations: Evaluation[];
  nextChallengeId: number;
  nextReminderId: number;
};

const STORAGE_KEY = `one-day-one.web-preview.${process.env.EXPO_PUBLIC_PREVIEW_ID || 'local'}.v1`;
const emptyStore = (): WebStore => ({
  challenges: [],
  records: {},
  reminders: [],
  settings: {},
  evaluations: [],
  nextChallengeId: 1,
  nextReminderId: 1,
});

let state: WebStore | undefined;

function store(): WebStore {
  if (!state) {
    try {
      const saved = typeof localStorage === 'undefined' ? null : localStorage.getItem(STORAGE_KEY);
      state = saved ? { ...emptyStore(), ...JSON.parse(saved) } : emptyStore();
      if (state?.settings && !state.settings.last_challenge_import && Array.isArray(state.challenges)) {
        const latest = state.challenges.reduce((date, item) => item?.importedOn && item.importedOn > date ? item.importedOn : date, '');
        if (latest) state.settings.last_challenge_import = latest;
      }
    } catch {
      state = emptyStore();
    }
  }
  return state!;
}

function persist(data = store()) {
  if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  state = data;
}

export async function getOnboardingComplete() {
  return store().settings.onboarding_complete === 'true';
}
export async function getThemePreference() {
  const theme = store().settings.theme;
  if (theme === 'dark') return true;
  if (theme === 'light') return false;
}
export async function setThemePreference(isDark: boolean | undefined) {
  const data = store();
  const theme = isDark === undefined ? 'system' : isDark ? 'dark' : 'light';
  persist({ ...data, settings: { ...data.settings, theme } });
}
export async function listEvaluations(): Promise<Evaluation[]> {
  const data = store();
  if (!data.settings[EVALUATION_COPY_KEY]) {
    const updated = new Map(data.evaluations.map(rule => [rule.minRate, rule]));
    DEFAULT_EVALUATIONS.forEach(rule => updated.set(rule.minRate, rule));
    data.evaluations = [...updated.values()];
    data.settings[EVALUATION_COPY_KEY] = 'true';
    persist();
  }
  return data.evaluations.map(rule => ({ ...rule }));
}

export async function getOnboardingDraft(): Promise<OnboardingPlan | undefined> {
  const draft = store().settings.onboarding_draft;
  return draft ? JSON.parse(draft) : undefined;
}
export async function setOnboardingComplete(draft?: OnboardingPlan) {
  const data = store();
  const settings: WebStore['settings'] = { ...data.settings, onboarding_complete: 'true' };
  if (draft) settings.onboarding_draft = JSON.stringify(draft);
  persist({ ...data, settings });
}
export async function getPrimaryChallengeId() {
  return Number(store().settings.primary_challenge) || null;
}
export async function setPrimaryChallengeId(id: number | null, ids: number[]) {
  const data = store();
  if (id !== null && !data.challenges.some(challenge => challenge.id === id && challenge.status === 'active')) return false;
  persist({ ...data, settings: { ...data.settings,
    primary_challenge: id === null ? '' : String(id), challenge_order: JSON.stringify(ids),
  } });
  return true;
}
export async function getChallengeOrder(): Promise<number[]> {
  return JSON.parse(store().settings.challenge_order ?? '[]');
}
export async function setChallengeOrder(ids: number[]) {
  store().settings.challenge_order = JSON.stringify(ids);
  persist();
}
export async function completeChallenge(id: number) {
  const challenge = store().challenges.find(item => item.id === id);
  if (challenge) {
    challenge.status = 'completed';
    persist();
  }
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

export async function getLastChallengeExport() {
  return store().settings.last_challenge_export;
}

export async function setLastChallengeExport(date: string) {
  const data = store();
  persist({ ...data, settings: { ...data.settings, last_challenge_export: date } });
}

export async function getLastChallengeImport() {
  return store().settings.last_challenge_import;
}

export async function importChallenge(challenge: TransferChallenge, title: string, importedOn: string) {
  const data = store();
  if (data.challenges.some(item => transferTitleKey(item.title) === transferTitleKey(title))) return false;

  const { records, reminders, ...fields } = challenge;
  const id = data.nextChallengeId;
  const first = reminders.filter(item => item.enabled).sort((a, b) => a.time.localeCompare(b.time))[0];
  persist({
    ...data,
    settings: { ...data.settings, last_challenge_import: importedOn },
    challenges: [...data.challenges, {
      ...fields, id, title: title.trim(), importedOn, reminderEnabled: Boolean(first), reminderTime: first?.time ?? '20:00',
    }],
    records: { ...data.records, [id]: records },
    reminders: [...data.reminders, ...reminders.map((reminder, index) => ({
      ...reminder, id: data.nextReminderId + index, challengeId: id,
    }))],
    nextChallengeId: id + 1,
    nextReminderId: data.nextReminderId + reminders.length,
  });
  return true;
}

export async function createChallenge(title: string, category: string, startDate: string, reminders: { time: string; message: string }[],
  plan?: ChallengePlan, finishOnboarding = false) {
  const current = store();
  const normalized = title.trim();
  if (current.challenges.some(challenge => challenge.title.trim().toLocaleLowerCase() === normalized.toLocaleLowerCase())) {
    throw new Error('이미 사용 중인 챌린지 이름입니다.');
  }

  const data = { ...current, challenges: [...current.challenges], reminders: [...current.reminders], settings: { ...current.settings } };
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
    plan,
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
  if (finishOnboarding) {
    data.settings.onboarding_complete = 'true';
    delete data.settings.onboarding_draft;
  }
  persist(data);
  return id;
}

export async function setChallengePlan(id: number, plan?: ChallengePlan) {
  const challenge = store().challenges.find(item => item.id === id);
  if (!challenge) return;
  challenge.plan = plan;
  persist();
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

export async function saveRecord(challengeId: number, date: string, outcome: DayRecord['outcome'] | null) {
  const data = store();
  const updated = applyRecordOutcome(data.records[challengeId] ?? [], date, outcome);
  persist({ ...data, records: { ...data.records, [challengeId]: updated } });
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
  const ids = new Set(data.challenges.map(item => item.id));
  const titles = new Set(data.challenges.map(item => item.title));
  for (const { key, title, startDate, targetDays, status, records } of demoChallenges(today)) {
    if (ids.has(Number(data.settings[key]))) continue;
    const id = data.nextChallengeId++;
    data.challenges.push({
      id, title: uniqueDemoTitle(title, titles), category: '테스트', startDate, targetDays, status,
      reminderEnabled: false, reminderTime: '20:00',
    });
    data.records[id] = records;
    data.settings[key] = String(id);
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
