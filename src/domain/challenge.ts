export type ChallengePlan = { reason: string; response: string };
export type Challenge = { id:number; title:string; category:string; startDate:string; targetDays:30|60|90; status:'active'|'completed'; reminderEnabled:boolean; reminderTime:string; plan?: ChallengePlan; importedOn?: string };
export type DashboardPeriod = 7 | 30 | 'all';
export type DayRecord = { date:string; outcome:'success'|'failure' };

export function applyRecordOutcome(records: DayRecord[], date: string, outcome: DayRecord['outcome'] | null): DayRecord[] {
  const updated = records.filter(day => day.date !== date);
  if (outcome !== null) updated.push({ date, outcome });
  return updated.sort((a, b) => a.date.localeCompare(b.date));
}
export type DayState = 'success'|'failure'|'unrecorded'|'pending'|'future';
export const localDateKey=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
export function isDateKey(input: unknown): input is string {
  if (typeof input !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(input)) return false;
  const date = new Date(input + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === input;
}
export function addDays(key:string,n:number){const [y,m,d]=key.split('-').map(Number);const date=new Date(y,m-1,d+n,12);return localDateKey(date)}
export function dayNumber(start:string,key:string){const [y,m,d]=start.split('-').map(Number),[a,b,c]=key.split('-').map(Number);return Math.floor((Date.UTC(a,b-1,c)-Date.UTC(y,m-1,d))/86400000)+1}
type ChallengeDates = Pick<Challenge, 'startDate' | 'targetDays'>;

export function dayState(ch: Challenge, key: string, records: DayRecord[], today = localDateKey()): DayState {
  if (key > today || !isDateKey(key) || key < ch.startDate || key > challengeGoalDate(ch)) return 'future';
  return records.find(record => record.date === key)?.outcome ?? (key === today ? 'pending' : 'unrecorded');
}

export function challengeGoalDate(ch: ChallengeDates) {
  return addDays(ch.startDate, ch.targetDays - 1);
}
export function nextChallengeTarget(targetDays: Challenge['targetDays']) {
  return targetDays === 30 ? 60 : targetDays === 60 ? 90 : null;
}

export function upcomingChallengeGoal(ch: Challenge, today: string) {
  const targetDays = nextChallengeTarget(ch.targetDays);
  if (!targetDays) return null;
  return {
    targetDays,
    goalDate: challengeGoalDate({ ...ch, targetDays }),
    remainingDays: Math.max(0, targetDays - Math.max(ch.targetDays, dayNumber(ch.startDate, today) - 1)),
  };
}
export function canRecordChallengeToday(ch: Challenge, today: string) {
  const day = dayNumber(ch.startDate, today);
  return day >= 1 && day <= ch.targetDays && (ch.status === 'active' || day === ch.targetDays);
}
export function challengeStats(ch: Challenge, records: DayRecord[], today = localDateKey(), periodStart = ch.startDate) {
  const elapsed = Math.max(0, Math.min(dayNumber(ch.startDate, today), ch.targetDays));
  const goalDate = challengeGoalDate(ch);
  const outcomes = new Map(records.map(record => [record.date, record.outcome]));
  const lastDay = outcomes.has(today) ? today : addDays(today, -1);
  const countedThrough = lastDay < goalDate ? lastDay : goalDate;
  const start = periodStart > ch.startDate ? periodStart : ch.startDate;
  const denominator = Math.max(0, dayNumber(start, countedThrough));
  let successful = 0;
  let recorded = 0;
  let streak = 0;
  let bestStreak = 0;
  for (let day = 0; day < denominator; day++) {
    const outcome = outcomes.get(addDays(start, day));
    if (outcome) recorded++;
    if (outcome === 'success') {
      successful++;
      streak++;
      bestStreak = Math.max(bestStreak, streak);
    } else {
      streak = 0;
    }
  }
  const rate = denominator ? Math.round(successful / denominator * 100) : 0;
  return { elapsed, denominator, successful, recorded, rate, streak, bestStreak, goalDate };
}
export function dashboardPeriodStart(today: string, period: DashboardPeriod) {
  return period === 'all' ? undefined : addDays(today, 1 - period);
}
export function canEditDate(key: string, today = localDateKey()) {
  return key <= today && key >= addDays(today, -4);
}

export function canEditChallengeDate(challenge: ChallengeDates, date: string, today = localDateKey()) {
  return isDateKey(date) && canEditDate(date, today) && date >= challenge.startDate && date <= challengeGoalDate(challenge);
}

export const NO_RECORDS_LABEL = '아직 기록 없음';
export const SUCCESS_RATE_BASIS = '지난 미기록일도 성공률 집계에 포함돼요.';

export function successRateBasis({ successful, denominator }: { successful: number; denominator: number }) {
  return `성공 ${successful}일 / 집계 ${denominator}일`;
}
