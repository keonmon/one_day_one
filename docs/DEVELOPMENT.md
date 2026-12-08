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

앱이 캘린더·챌린지 상세·전체 기록·설정 등 화면 종류가 바뀔 때, 백그라운드에서 복귀할 때, 같은 화면에 60초간 머물 때 배너를 갱신합니다. 화면 종류가 바뀌면 새 배너를 불러올 때까지 하단 공간을 접어 둡니다. SDK의 중복 요청을 막으려면 실제 배너 광고 단위의 [AdMob 자동 갱신](https://support.google.com/admob/answer/3245199)을 끄세요.

## GitHub Actions Android 빌드

| 워크플로 | 프로필 | Android 앱 ID | 광고 | 결과물 |
| --- | --- | --- | --- | --- |
| Android Preview APK | preview | `com.keonmon.onedayone.preview` | 테스트 | 직접 설치하는 서명된 APK |
| Android Production AAB | production | `com.keonmon.onedayone` | 실제 | Play Console에 제출할 업로드 키로 서명된 AAB |

GitHub 저장소의 **Settings → Environments**에서 `android-preview`와 `android-production`을 생성합니다. `android-production`의 배포 브랜치는 `main`으로 제한합니다. 각 환경에 아래 네 가지 **Environment secrets**를 등록합니다. 프리뷰에는 테스트 전용 키를 한 번 만들어 계속 사용하고, 공식 배포에는 Play Console에 등록한 업로드 키를 사용합니다.

- `ANDROID_KEYSTORE_BASE64` — 서명 키 파일을 Base64로 인코딩한 값
- `ANDROID_KEYSTORE_PASSWORD` — 키 저장소 비밀번호
- `ANDROID_KEY_ALIAS` — 키 별칭
- `ANDROID_KEY_PASSWORD` — 키 비밀번호

Windows PowerShell에서는 `[Convert]::ToBase64String([IO.File]::ReadAllBytes('C:\path\to\upload.jks'))`로 서명 키 파일을 인코딩할 수 있습니다. 출력값과 키 파일은 Git에 넣지 말고 해당 환경의 Secret에만 등록합니다.

**Actions → Android Preview APK → Run workflow**에서 테스트할 브랜치를 고릅니다. 앱 이름은 ONE DAY ONE Preview이며, 별도 앱으로 설치됩니다. 프리뷰의 `versionCode`는 실행 번호를 사용합니다. 공식 배포는 **Actions → Android Production AAB**에서 `main`을 선택한 뒤, Play Console에 이전에 올린 값보다 큰 `versionCode`를 입력합니다.

두 파일은 완료된 실행의 **Artifacts**에서 7일 동안 내려받을 수 있습니다. 공개 저장소에서는 GitHub에 로그인한 독자가 결과물에 접근할 수 있습니다. 공식 AAB 빌드는 Play Console에 자동 제출하지 않습니다.
