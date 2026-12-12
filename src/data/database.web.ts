import { applyRecordOutcome, canEditChallengeDate, isDateKey, type Challenge, type ChallengePlan, type DayRecord } from '../domain/challenge';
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

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isDayRecord(value: unknown): value is DayRecord {
  return isObject(value) && isDateKey(value.date) && (value.outcome === 'success' || value.outcome === 'failure');
}

function parseStore(saved: string | null): WebStore {
  if (!saved) return emptyStore();
  let input: unknown;
  try { input = JSON.parse(saved); }
  catch { return emptyStore(); }
  if (!isObject(input)) return emptyStore();

  const settings = isObject(input.settings)
    ? Object.fromEntries(Object.entries(input.settings).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
    : {};
  const records = isObject(input.records)
    ? Object.fromEntries(Object.entries(input.records).flatMap(([id, rows]) =>
        /^\d+$/.test(id) && Array.isArray(rows) ? [[id, rows.filter(isDayRecord)]] : []))
    : {};
  const reminders: ChallengeReminder[] = Array.isArray(input.reminders) ? input.reminders : [];
  const challenges: Challenge[] = Array.isArray(input.challenges) ? input.challenges : [];
  if (!settings.last_challenge_import) {
    const latest = challenges.reduce((date, item) => item?.importedOn && item.importedOn > date ? item.importedOn : date, '');
    if (latest) settings.last_challenge_import = latest;
  }
  return {
    challenges: Array.isArray(input.reminders) ? challenges.map(challenge => withReminderSummary(challenge, reminders)) : challenges,
    records, reminders, settings,
    evaluations: Array.isArray(input.evaluations) ? input.evaluations : [],
    nextChallengeId: nextId(input.nextChallengeId, challenges),
    nextReminderId: nextId(input.nextReminderId, reminders),
  };
}

function nextId(saved: unknown, rows: { id: number }[]) {
  const minimum = rows.reduce((next, row) => Number.isSafeInteger(row?.id) ? Math.max(next, row.id + 1) : next, 1);
  return typeof saved === 'number' && Number.isSafeInteger(saved) ? Math.max(saved, minimum) : minimum;
}

function store(): WebStore {
  state ??= parseStore(typeof localStorage === 'undefined' ? null : localStorage.getItem(STORAGE_KEY));
  return state;
}

function persist(data: WebStore) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (cause) {
    throw new Error('브라우저에 저장하지 못했어요. 저장 공간이나 브라우저 설정을 확인해 주세요.', { cause });
  }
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
  if (data.settings[EVALUATION_COPY_KEY]) return data.evaluations.map(rule => ({ ...rule }));
  const updated = new Map(data.evaluations.map(rule => [rule.minRate, rule]));
  DEFAULT_EVALUATIONS.forEach(rule => updated.set(rule.minRate, rule));
  const evaluations = [...updated.values()];
  persist({ ...data, evaluations, settings: { ...data.settings, [EVALUATION_COPY_KEY]: 'true' } });
  return evaluations.map(rule => ({ ...rule }));
}

export async function getOnboardingDraft(): Promise<OnboardingPlan | undefined> {
  const draft = store().settings.onboarding_draft;
  if (!draft) return undefined;
  try {
    const value: unknown = JSON.parse(draft);
    if (!isObject(value) || !isObject(value.goal)) return;
    const { category, title } = value.goal;
    if (typeof value.reason === 'string' && typeof value.response === 'string'
      && (category === '금연' || category === '금주' || category === '카페인 프리' || category === '나만의 챌린지')
      && (title === undefined || typeof title === 'string')) return { goal: { category, title }, reason: value.reason, response: value.response };
  } catch { return undefined; }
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
  const saved = store().settings.challenge_order;
  if (!saved) return [];
  try {
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed.filter(Number.isSafeInteger) : [];
  } catch { return []; }
}
export async function setChallengeOrder(ids: number[]) {
  const data = store();
  persist({ ...data, settings: { ...data.settings, challenge_order: JSON.stringify(ids) } });
}
export async function completeChallenge(id: number) {
  updateChallenge(id, { status: 'completed' });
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
  persist({
    ...data,
    settings: { ...data.settings, last_challenge_import: importedOn },
    challenges: [...data.challenges, {
      ...fields, id, title: title.trim(), importedOn, ...reminderSummary(reminders),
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
    ...reminderSummary(reminders.map(reminder => ({ ...reminder, enabled: true }))),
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
  updateChallenge(id, { plan });
}

export async function addChallengeReminder(challengeId: number, time: string, message: string) {
  const data = store();
  if (!data.challenges.some(item => item.id === challengeId)) throw new Error('챌린지를 찾지 못했어요.');
  const id = data.nextReminderId;
  persistReminders({ ...data, nextReminderId: id + 1 }, challengeId,
    [...data.reminders, { id, challengeId, time, message: message.trim(), enabled: true }]);
}

export async function updateChallengeReminder(id: number, time: string, message: string) {
  editChallengeReminder(id, { time, message: message.trim() });
}
export async function setReminderEnabled(id: number, enabled: boolean) {
  editChallengeReminder(id, { enabled });
}

export async function deleteChallengeReminder(id: number) {
  editChallengeReminder(id);
}

export async function listRecords(challengeId: number): Promise<DayRecord[]> {
  return [...(store().records[challengeId] || [])].sort((a, b) => a.date.localeCompare(b.date));
}

export async function saveRecord(challengeId: number, date: string, outcome: DayRecord['outcome'] | null) {
  const data = store();
  const challenge = data.challenges.find(item => item.id === challengeId);
  if (!challenge || !canEditChallengeDate(challenge, date)) throw new Error('이 날짜의 기록은 변경할 수 없어요.');
  const updated = applyRecordOutcome(data.records[challengeId] ?? [], date, outcome);
  persist({ ...data, records: { ...data.records, [challengeId]: updated } });
}

export async function setTarget(challengeId: number, target: 60 | 90) {
  updateChallenge(challengeId, { targetDays: target, status: 'active' });
}

export async function deleteChallenge(challengeId: number) {
  const data = store();
  const records = { ...data.records };
  delete records[challengeId];
  persist({ ...data, records, challenges: data.challenges.filter(item => item.id !== challengeId),
    reminders: data.reminders.filter(item => item.challengeId !== challengeId) });
}

export async function seedDemoData(today: string) {
  const current = store();
  const data = { ...current, challenges: [...current.challenges], records: { ...current.records }, settings: { ...current.settings } };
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
  persist(data);
}

function updateChallenge(id: number, patch: Partial<Challenge>) {
  const data = store();
  if (!data.challenges.some(item => item.id === id)) return;
  persist({ ...data, challenges: data.challenges.map(item => item.id === id ? { ...item, ...patch } : item) });
}

function editChallengeReminder(id: number, patch?: Partial<ChallengeReminder>) {
  const data = store();
  const reminder = data.reminders.find(item => item.id === id);
  if (!reminder) return;
  const reminders = patch ? data.reminders.map(item => item.id === id ? { ...item, ...patch } : item)
    : data.reminders.filter(item => item.id !== id);
  persistReminders(data, reminder.challengeId, reminders);
}

function persistReminders(data: WebStore, challengeId: number, reminders: ChallengeReminder[]) {
  persist({ ...data, reminders, challenges: data.challenges.map(item => item.id === challengeId ? withReminderSummary(item, reminders) : item) });
}

function withReminderSummary(challenge: Challenge, reminders: ChallengeReminder[]) {
  return { ...challenge, ...reminderSummary(reminders.filter(row => row?.challengeId === challenge.id)) };
}

function reminderSummary(reminders: { time: string; enabled: boolean }[]) {
  const first = reminders.reduce<string | undefined>((earliest, row) =>
    row.enabled && typeof row.time === 'string' && (!earliest || row.time < earliest) ? row.time : earliest, undefined);
  return { reminderEnabled: Boolean(first), reminderTime: first ?? '20:00' };
}
