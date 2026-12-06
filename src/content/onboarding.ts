import type { ChallengePlan } from '../domain/challenge';
import { PLAN_ACTIONS, PLAN_REASONS, PLAN_SITUATIONS, planResponse } from './challengePlans';

export type OnboardingGoal = {
  category: '금연' | '금주' | '카페인 프리' | '나만의 챌린지';
  title?: string;
};

export type OnboardingPlan = ChallengePlan & { goal: OnboardingGoal };

export function onboardingTitle(plan: OnboardingPlan) {
  return plan.goal.title ?? plan.goal.category;
}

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
    options: PLAN_REASONS,
  },
  {
    title: '어떤 순간에\n가장 흔들릴 것 같아요?',
    description: '습관이 다시 올라오는 순간을 떠올리면 그때 해볼 행동을 미리 정할 수 있어요.',
    options: PLAN_SITUATIONS.map(option => option.label),
  },
  {
    title: '그 순간, 무엇을\n해볼 수 있을까요?',
    description: '준비 없이도 바로 해볼 수 있는 작은 행동을 골라보세요.',
    options: PLAN_ACTIONS.map(option => option.label),
  },
] as const;

export function needsOnboardingTitle(option: number) {
  return ONBOARDING_GOALS[option]?.category === '나만의 챌린지';
}

export function buildOnboardingPlan(answers: Record<number, number>, customTitle: string): OnboardingPlan | null {
  const goal = ONBOARDING_GOALS[answers[0]];
  const reason = ONBOARDING_QUESTIONS[1].options[answers[1]];
  const response = planResponse(answers[2], answers[3]);
  const title = needsOnboardingTitle(answers[0]) ? customTitle.trim() : goal?.title;
  if (!goal || !reason || !response) return null;
  return title ? { goal: { category: goal.category, title }, reason, response } : null;
}
