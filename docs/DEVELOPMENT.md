# 개발 환경과 실행

## Windows 설치 순서
1. Git, Node.js LTS, Android Studio를 설치합니다.
2. Android Studio에서 Android SDK와 플랫폼 도구를 설치하고 환경 변수/기기 USB 디버깅을 설정합니다.
3. 저장소에서 `npm install` 후 `npx expo start`로 Expo 개발 서버를 실행합니다.
4. 기본 UI 개발은 Expo Go와 QR 코드로 Android/iPhone에서 확인합니다. Expo Go 지원 여부는 Expo SDK에 포함된 네이티브 모듈 버전에 따릅니다.
5. 알림·SQLite의 실제 기기 검증 및 네이티브 설정이 필요한 경우 development build를 사용합니다. 이 프로젝트는 `expo-sqlite`, `expo-notifications` config plugin을 선언했습니다.

## iOS와 배포
Windows에는 Xcode가 없어 로컬 iOS 네이티브 빌드를 할 수 없습니다. Expo 클라우드 빌드(EAS)를 쓰면 Windows에서 iOS 빌드를 요청할 수 있지만 무료 사용량/기능 제한은 변동될 수 있습니다. App Store 배포에는 Apple Developer Program 계정과 연회비가 필요하며 최신 금액·지역 정책을 출시 시점에 확인합니다. Android 로컬 개발은 무료 도구로 시작할 수 있고 Google Play 배포에는 개발자 계정 등록비와 정책 준수가 필요합니다.

## 비용 계획
무료 시작: React Native, Expo SDK, TypeScript, SQLite, Git/GitHub 무료 범위 및 실기기 로컬 테스트. 비용 발생 가능: EAS 한도 초과, Apple 계정, Google Play 등록, 이후 서버·도메인·백업·모니터링·푸시 인프라, 앱용 광고 운영 관련 요건. MVP는 서버/로그인/커뮤니티를 두지 않아 서버 비용이 없습니다.

## Git 흐름
작은 단위로 `feat/challenge-calendar`, `feat/daily-records` 같은 브랜치를 만들고 기능별 커밋을 쌓습니다. GitHub에 push한 뒤 diff를 확인하고 main으로 병합합니다. SQLite 파일, 키/토큰, 빌드 산출물은 커밋하지 않습니다.

## Expo Go 구분
컴포넌트와 JavaScript/TypeScript 로직은 Expo Go에서 빠르게 확인할 수 있습니다. 네이티브 모듈의 정확한 지원 범위는 SDK 버전별로 확인해야 하며, 실제 로컬 알림 동작·권한과 향후 위젯은 실기기 development build 검증을 기준으로 합니다. iOS 실기기 개발 빌드/배포에는 Apple 서명 조건을 확인합니다.

## Android 하단 배너

Android Studio의 SDK와 JDK를 설치한 환경에서 휴대폰을 연결하고 `pnpm.cmd run android --device`를 실행합니다. 휴대폰에 새로 설치된 ONE DAY ONE을 열고 온보딩을 지나면 하단에 Google 테스트 배너가 표시됩니다. Android 배너 설정을 바꾼 경우 네이티브 앱을 다시 빌드합니다.

기존 `android` 디렉터리가 있는 작업 복사본에서 광고 네이티브 설정을 처음 적용할 때는 `pnpm.cmd exec expo prebuild --platform android --no-install --no-clean`으로 매니페스트를 갱신한 후 빌드합니다. Android 디버그 앱은 하단에 SDK 초기화 상태나 배너 요청 오류를 표시합니다.

실제 광고를 요청하는 Android 릴리스는 빌드 환경에서 `EXPO_PUBLIC_ADMOB_LIVE_ANDROID=1`을 설정합니다. 출시 전에 AdMob에 스토어 등록정보를 연결하고, 앱 인증과 광고 게재 심사를 진행하며, AdMob의 개인 정보 보호 및 메시지 설정을 확인합니다. 앱은 Google 동의 SDK에서 광고 요청 가능 상태를 확인한 다음 실제 광고를 요청합니다.
