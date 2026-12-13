# one day one

ONE DAY ONE은 작은 실천을 날짜별로 쌓아가는 습관 형성 앱입니다.

## MVP

- iOS와 Android용 React Native, Expo, TypeScript 앱
- 습관별 기여 그래프를 모은 홈, 월별 캘린더, 수정 가능한 습관 색상
- `해냈어요`로 하루 실천 횟수 누적, 실천율과 연속 실천 집계
- 30일, 60일, 90일 달성 표시와 보관·재개
- 기기 예약 알림과 습관 파일 내보내기·가져오기
- Android에서 하단 AdMob 배너 제공. 개발·프리뷰 빌드는 테스트 광고 사용
- iOS는 광고 없이 제공하며, SDK 도입은 후속 항목으로 관리
- 습관과 기록은 기기에 저장하며 로그인 없이 사용

실행 방법은 [개발 가이드](docs/DEVELOPMENT.md), 날짜·기록 규칙은 [제품 명세](docs/PRODUCT_SPEC.md)를 참고하세요.

```bash
pnpm install
pnpm start
```
