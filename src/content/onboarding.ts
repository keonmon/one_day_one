export const ONBOARDING_INTRO = {
  title: '작은 습관부터,\n오늘 한 번',
  description: '실천할 때마다 ‘해냈어요’를 누르면\n오늘의 칸이 채워져요.',
};

export const FIRST_PRACTICE_HINT = '첫 실천을 마치면 여기서 기록해요.';

export const HABIT_EXAMPLE_GROUPS = [
  { category: '운동', featured: 2, examples: [
    { keyword: '5,000걸음', title: '하루 5,000걸음 걷기' },
    { keyword: '오운완', title: '오운완 · 20분 운동하기' },
    { keyword: '산책', title: '점심 먹고 10분 산책하기' },
    { keyword: '스트레칭', title: '일어나서 5분 스트레칭하기' },
    { keyword: '러닝', title: '가볍게 1km 달리기' },
    { keyword: '계단 오르기', title: '계단 3층 걷기' },
  ] },
  { category: '수면·회복', featured: 1, examples: [
    { keyword: '취침 준비', title: '밤 10시 전에 잘 준비 마치기' },
    { keyword: '잠들기 전 휴대폰', title: '잠들기 30분 전에 휴대폰 내려놓기' },
    { keyword: '아침 햇빛', title: '아침에 창문 열고 햇빛 쬐기' },
    { keyword: '물 한 잔', title: '일어나서 물 한 잔 마시기' },
    { keyword: '폼롤러', title: '퇴근 후 5분 폼롤러 하기' },
  ] },
  { category: '마음 돌보기', featured: 1, examples: [
    { keyword: '명상', title: '3분 명상하기' },
    { keyword: '감사 일기', title: '감사한 일 한 줄 쓰기' },
    { keyword: '기분 기록', title: '오늘 기분 한 단어로 적기' },
    { keyword: '심호흡', title: '천천히 숨 다섯 번 쉬기' },
    { keyword: '셀프 칭찬', title: '잠들기 전 잘한 일 하나 적기' },
  ] },
  { category: '배움·취미', featured: 0, examples: [
    { keyword: '독서', title: '책 5쪽 읽기' },
    { keyword: '영어 회화', title: '영어 한 문장 소리 내어 말하기' },
    { keyword: '사진 한 장', title: '하루 한 장 사진 남기기' },
    { keyword: '아티클 읽기', title: '관심 있는 글 한 편 읽기' },
    { keyword: '그림 그리기', title: '좋아하는 것 10분 그리기' },
    { keyword: '악기 연습', title: '악보 한 줄 연습하기' },
  ] },
  { category: '디지털·집중', featured: 0, examples: [
    { keyword: '집중 타이머', title: '25분 집중 타이머 한 번 끝내기' },
    { keyword: 'SNS 쉬기', title: '일어나서 10분 동안 SNS 없이 보내기' },
    { keyword: '폰 없는 식사', title: '밥 먹는 동안 휴대폰 내려놓기' },
    { keyword: '알림 정리', title: '안 보는 알림 하나 끄기' },
    { keyword: '투두 리스트', title: '투두 리스트에서 중요한 일 하나 끝내기' },
  ] },
  { category: '생활·정리', featured: 0, examples: [
    { keyword: '책상 정리', title: '자리를 뜨기 전에 책상 2분 정리하기' },
    { keyword: '가계부', title: '오늘 쓴 돈 한 건 기록하기' },
    { keyword: '텀블러', title: '외출할 때 텀블러 챙기기' },
    { keyword: '채소 챙기기', title: '채소 한 가지 곁들여 먹기' },
    { keyword: '내일 옷 준비', title: '다음 날 입을 옷 꺼내두기' },
  ] },
] as const;
