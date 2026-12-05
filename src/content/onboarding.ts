import type { ChallengePlan } from '../domain/challenge';

export type OnboardingGoal = {
  category: '금연' | '금주' | '카페인 프리' | '나만의 챌린지';
  title?: string;
};

export type OnboardingPlan = ChallengePlan & { goal: OnboardingGoal };

const ONBOARDING_GOALS: readonly (OnboardingGoal & { label: string })[] = [
  { label: '담배 없는 하루를 보내고 싶어요', category: '금연', title: '금연' },
  { label: '술 없는 하루를 보내고 싶어요', category: '금주', title: '금주' },
  { label: '카페인 없는 하루를 보내고 싶어요', category: '카페인 프리', title: '카페인 프리' },
  { label: '내가 정한 습관을 바꾸고 싶어요', category: '나만의 챌린지' },
];

export const ONBOARDING_QUESTIONS = [
  {
    title: '오늘, 무엇 하나를\n바꾸고 싶어요?',
    description: '30일 챌린지도 오늘 하루에서 시작해요. 지금 가장 마음이 가는 목표를 골라보세요.',
    options: ONBOARDING_GOALS.map(goal => goal.label),
  },
  {
    title: '그 변화가 내게\n왜 중요할까요?',
    description: '마음이 흔들리는 날에도 돌아올 수 있는 이유를 하나 골라보세요.',
    options: ['몸이 좀 더 가벼웠으면 해요', '내 시간과 에너지를 되찾고 싶어요', '나와 한 약속을 지켜보고 싶어요', '일단 한번 해보고 싶어요'],
  },
  {
    title: '어떤 순간에\n가장 흔들릴 것 같아요?',
    description: '습관이 다시 올라오는 순간을 떠올리면 그때 해볼 행동을 미리 정할 수 있어요.',
    options: ['식사를 마친 직후', '일이나 공부에 지쳤을 때', '평소 하던 시간이 됐을 때', '아직 잘 모르겠어요'],
  },
  {
    title: '그 순간, 무엇을\n해볼 수 있을까요?',
    description: '준비 없이도 바로 해볼 수 있는 작은 행동을 골라보세요.',
    options: ['물 한 잔 마시기', '잠깐 자리에서 일어나기', '5분 뒤에 다시 생각하기', '시작하려던 이유를 떠올리기'],
  },
] as const;

const situations = [
  '식사를 마치면',
  '일이나 공부에 지치면',
  '평소 하던 시간이 되면',
  '흔들리는 순간이 찾아오면',
];
const actions = [
  '물 한 잔을 마셔볼게요.',
  '잠깐 자리에서 일어나볼게요.',
  '5분 뒤에 다시 생각해 볼게요.',
  '시작하려던 이유를 떠올려볼게요.',
];

export function buildOnboardingPlan(answers: Record<number, number>): OnboardingPlan | null {
  const goal = ONBOARDING_GOALS[answers[0]];
  const reason = ONBOARDING_QUESTIONS[1].options[answers[1]];
  const situation = situations[answers[2]];
  const action = actions[answers[3]];
  if (!goal || !reason || !situation || !action) return null;
  return { goal, reason, response: `${situation} ${action}` };
}
