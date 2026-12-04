export type Evaluation = { minRate: number; title: string; message: string };
export const EVALUATION_COPY_KEY = 'dashboard_evaluations_warm_copy';

// These messages apply to every challenge and to the combined dashboard.
export const DEFAULT_EVALUATIONS: readonly Evaluation[] = [
  { minRate: -3, title: '한 줄씩 남겨 봐요', message: '기록이 집계한 날의 절반보다 적어요. 잘 풀린 날도, 어려웠던 날도 그대로 남겨도 좋아요.' },
  { minRate: -2, title: '첫 걸음을 남겼어요', message: '아직 기록한 날이 세 번보다 적어요. 편할 때 하루씩 남기다 보면 나만의 흐름이 보여요.' },
  { minRate: -1, title: '첫 기록을 기다리고 있어요', message: '준비되면 첫 하루를 남겨 보세요. 오늘도 시작하기에 좋은 날이에요.' },
  { minRate: 0, title: '오늘부터 다시 이어가도 좋아요', message: '마음처럼 되지 않은 날도 여정의 일부예요. 오늘 할 수 있는 작은 한 가지를 골라 봐요.' },
  { minRate: 40, title: '나에게 맞는 방법을 찾고 있어요', message: '조금 수월했던 날에 무엇이 도움이 됐는지 떠올려 보세요.' },
  { minRate: 65, title: '나만의 리듬이 생겼어요', message: '지금까지 쌓은 날들이 보여요. 편한 속도로 한 걸음 더 이어가 봐요.' },
  { minRate: 85, title: '하루하루 잘 이어오고 있어요', message: '잘 이어온 날을 천천히 돌아보세요. 작은 선택이 꽤 멀리 데려다줬어요.' },
  { minRate: 95, title: '꾸준함이 쌓인 시간이에요', message: '대부분의 날에 정한 목표를 지켰어요. 나에게 가장 잘 맞았던 방법을 기억해 두세요.' },
];

export function evaluationFor(evaluations: readonly Evaluation[], recorded: number, days: number, successes: number) {
  if (recorded < 3 || recorded * 2 < days) {
    const rule = recorded === 0 ? -1 : recorded < 3 ? -2 : -3;
    return evaluations.find(evaluation => evaluation.minRate === rule);
  }
  const score = days ? 100 * successes / days : 0;
  return evaluations.reduce<Evaluation | undefined>((match, rule) =>
    rule.minRate >= 0 && rule.minRate <= score && (!match || rule.minRate > match.minRate) ? rule : match, undefined);
}
