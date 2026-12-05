export const PLAN_REASONS = [
  '몸이 좀 더 가벼웠으면 해요',
  '내 시간과 에너지를 되찾고 싶어요',
  '나와 한 약속을 지켜보고 싶어요',
  '일단 한번 해보고 싶어요',
] as const;

export const PLAN_SITUATIONS = [
  { label: '식사를 마친 직후', phrase: '식사를 마치면' },
  { label: '일이나 공부에 지쳤을 때', phrase: '일이나 공부에 지치면' },
  { label: '평소 하던 시간이 됐을 때', phrase: '평소 하던 시간이 되면' },
  { label: '아직 잘 모르겠어요', phrase: '흔들리는 순간이 찾아오면' },
] as const;

export const PLAN_ACTIONS = [
  { label: '물 한 잔 마시기', phrase: '물 한 잔을 마셔볼게요.' },
  { label: '잠깐 자리에서 일어나기', phrase: '잠깐 자리에서 일어나볼게요.' },
  { label: '5분 뒤에 다시 생각하기', phrase: '5분 뒤에 다시 생각해 볼게요.' },
  { label: '시작하려던 이유를 떠올리기', phrase: '시작하려던 이유를 떠올려볼게요.' },
] as const;

export function planResponse(situation: number, action: number) {
  const start = PLAN_SITUATIONS[situation]?.phrase;
  const finish = PLAN_ACTIONS[action]?.phrase;
  return start && finish ? `${start} ${finish}` : undefined;
}

export function planChoices(response: string) {
  const situation = PLAN_SITUATIONS.findIndex(option => response.startsWith(`${option.phrase} `));
  const action = PLAN_ACTIONS.findIndex(option => response.endsWith(` ${option.phrase}`));
  return planResponse(situation, action) === response ? { situation, action } : { situation: -1, action: -1 };
}
