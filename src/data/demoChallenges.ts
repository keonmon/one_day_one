import { addDays, type HabitColor } from '../domain/challenge';
import { t } from '../i18n';
import type { TransferHabit } from '../domain/challengeTransfer';

export function demoHabits(today: string): (TransferHabit & { key: string })[] {
  const samples = [
    ['reading', '책 읽기 예시', '독서', 'leaf', 130],
    ['walking', '산책 예시', '걷기', 'ocean', 62],
    ['stretching', '스트레칭 예시', '스트레칭', 'lavender', 38],
  ] as const;
  return samples.map(([key, title, category, color, length], index) => {
    const startDate = addDays(today, -length);
    return {
      key: `demo_habit_${key}`, title: t(title), category, color: color satisfies HabitColor, startDate, reminders: [],
      archivePeriods: index === 2 ? [{ startDate: addDays(today, -8) }] : index === 1
        ? [{ startDate: addDays(today, -20), endDate: addDays(today, -14) }] : [],
      records: Array.from({ length }, (_, day) => ({ date: addDays(startDate, day), count: day % 6 + 1 }))
        .filter((_, day) => day % 5 !== 1 && (index !== 2 || day < length - 8)
          && (index !== 1 || day < length - 20 || day >= length - 14)),
    };
  });
}

export function uniqueDemoTitle(base: string, titles: Set<string>) {
  let title = base;
  let suffix = 2;
  while (titles.has(title)) title = `${base} ${suffix++}`;
  titles.add(title);
  return title;
}
