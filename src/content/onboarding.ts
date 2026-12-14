export const ONBOARDING_INTRO = {
  title: '작은 습관부터\n오늘 한 번',
  description: '원하는 습관을 만들고, 실천할 때마다 해냈어요를 눌러 보세요. 매일의 기록이 홈에 쌓이고, 첫 실천으로 첫 걸음 배지를 받아요.',
};

export const HABIT_CATEGORIES = [
  { id: '독서', title: '책 읽기', smallStep: '책 한 페이지 읽기' },
  { id: '걷기', title: '가볍게 걷기', smallStep: '집 앞을 5분만 걷기' },
  { id: '스트레칭', title: '스트레칭', smallStep: '어깨와 목을 한 번씩 풀기' },
  { id: '물 마시기', title: '물 마시기', smallStep: '물 한 잔 마시기' },
  { id: '직접 입력', title: '', smallStep: '2분 안에 끝낼 수 있는 작은 행동부터 시작하기' },
] as const;

export const HABIT_REASONS = [
  { label: '몸과 마음을 돌보고 싶어요', tip: '지친 날에도 할 수 있을 만큼 작게 시작해 보세요.' },
  { label: '하루에 규칙을 만들고 싶어요', tip: '이미 매일 하는 일 바로 뒤에 새 습관을 붙여 보세요.' },
  { label: '좋아하는 일에 시간을 쓰고 싶어요', tip: '하루 중 편하게 비울 수 있는 짧은 시간을 골라 보세요.' },
] as const;

export const HABIT_CUES = [
  { label: '아침 준비를 마친 뒤', time: '08:00' },
  { label: '점심을 먹은 뒤', time: '13:00' },
  { label: '저녁에 여유가 생길 때', time: '20:00' },
] as const;
