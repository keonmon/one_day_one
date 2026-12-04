import { addDays, type Challenge, type DayRecord } from '../domain/challenge';

type DemoCase = {
  key: string; title: string; daysAgo: number; targetDays: Challenge['targetDays'];
  status?: Challenge['status']; onDay: (day: number, isToday: boolean) => DayRecord['outcome'] | undefined;
};

const DEMO_CASES: DemoCase[] = [
  { key: 'today-empty', title: '오늘 시작 · 테스트', daysAgo: 0, targetDays: 30, onDay: () => undefined },
  { key: 'first-success', title: '첫날 성공 · 테스트', daysAgo: 0, targetDays: 30, onDay: () => 'success' },
  { key: 'first-failure', title: '첫날 어려움 · 테스트', daysAgo: 0, targetDays: 30, onDay: () => 'failure' },
  { key: 'sparse', title: '미기록 많음 · 테스트', daysAgo: 21, targetDays: 30,
    onDay: (day, isToday) => isToday ? undefined : day % 6 === 0 ? 'success' : day % 7 === 0 ? 'failure' : undefined },
  { key: 'restart', title: '다시 시작 · 테스트', daysAgo: 16, targetDays: 30,
    onDay: day => day < 9 ? 'failure' : day > 12 ? 'success' : undefined },
  { key: 'streak', title: '연속 성공 · 테스트', daysAgo: 13, targetDays: 30,
    onDay: (_day, isToday) => isToday ? undefined : 'success' },
  { key: 'goal-30', title: '30일 도달 · 테스트', daysAgo: 29, targetDays: 30,
    onDay: day => day % 5 === 0 ? 'failure' : 'success' },
  { key: 'active-60', title: '60일 진행 · 테스트', daysAgo: 42, targetDays: 60,
    onDay: day => day % 7 === 3 ? undefined : day % 6 === 1 ? 'failure' : 'success' },
  { key: 'goal-60', title: '60일 도달 · 테스트', daysAgo: 59, targetDays: 60,
    onDay: day => day % 4 === 1 ? 'failure' : 'success' },
  { key: 'active-90', title: '90일 진행 · 테스트', daysAgo: 68, targetDays: 90,
    onDay: (day, isToday) => isToday || day % 8 === 2 ? undefined : day % 5 === 1 ? 'failure' : 'success' },
  { key: 'goal-90', title: '90일 도달 · 테스트', daysAgo: 89, targetDays: 90, onDay: () => 'success' },
  { key: 'completed-90', title: '90일 완료 · 테스트', daysAgo: 102, targetDays: 90, status: 'completed',
    onDay: day => day % 13 === 6 ? 'failure' : 'success' },
];

export function demoChallenges(today: string) {
  return DEMO_CASES.map(({ key, title, daysAgo, targetDays, status = 'active', onDay }) => {
    const startDate = addDays(today, -daysAgo);
    const records: DayRecord[] = [];
    for (let day = 0; day <= daysAgo && day < targetDays; day++) {
      const outcome = onDay(day, day === daysAgo);
      if (outcome) records.push({ date: addDays(startDate, day), outcome });
    }
    return { key: `demo_challenge_${key}`, title, startDate, targetDays, status, records };
  });
}

export function uniqueDemoTitle(title: string, existing: Set<string>) {
  let next = title;
  let number = 2;
  while (existing.has(next)) next = `${title} ${number++}`;
  existing.add(next);
  return next;
}
