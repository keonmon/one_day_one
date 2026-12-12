# one day one

하루에 하나, 끊어내는 하루. 완벽함보다 지속 가능성을 돕는 챌린지 앱입니다.

## MVP

- iOS와 Android용 React Native, Expo, TypeScript 앱
- 여러 챌린지와 기기 내 SQLite 저장
- 날짜별 성공·실패 기록, 달력, 성공률과 연속 성공
- 시작일을 1일 차로 계산하는 30·60·90일 누적 목표
- 기기 예약 알림과 챌린지 파일 내보내기·가져오기
- Android에서 하단 AdMob 배너 제공. 개발·프리뷰 빌드는 테스트 광고 사용
- iOS는 광고 없이 제공하며, SDK 도입은 후속 항목으로 관리
- 챌린지와 기록은 기기에 저장하며 로그인 없이 사용

실행 방법은 [개발 가이드](docs/DEVELOPMENT.md), 날짜·기록 규칙은 [제품 명세](docs/PRODUCT_SPEC.md)를 참고하세요.

```bash
pnpm install
pnpm start
```
