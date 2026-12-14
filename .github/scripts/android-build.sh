#!/usr/bin/env bash
set -euo pipefail
umask 077
export ANDROID_KEYSTORE_FILE="$(mktemp "$RUNNER_TEMP/onedayone-keystore.XXXXXXXX")"
trap 'rm -f -- "$ANDROID_KEYSTORE_FILE"' EXIT
if ! printf '%s' "$ANDROID_KEYSTORE_BASE64" | base64 --decode > "$ANDROID_KEYSTORE_FILE"; then
  echo '::error::ANDROID_KEYSTORE_BASE64 is not valid Base64.'
  exit 1
fi
unset ANDROID_KEYSTORE_BASE64
export LANG=C.UTF-8
fingerprint() {
  sed -nE 's/.*(SHA256:|SHA-256 digest:)[[:space:]]*([[:xdigit:]:]+).*/\2/p' | tr -d ':' | tr '[:upper:]' '[:lower:]'
}
if ! report="$(keytool -J-Duser.language=en -list -v -keystore "$ANDROID_KEYSTORE_FILE" -alias "$ANDROID_KEY_ALIAS" -storepass:env ANDROID_KEYSTORE_PASSWORD 2>&1)"; then
  case "$report" in
    *'does not exist'*) echo '::error::ANDROID_KEY_ALIAS does not exist in the uploaded keystore.' ;;
    *'password was incorrect'*|*'password was tampered'*) echo '::error::ANDROID_KEYSTORE_PASSWORD does not unlock the uploaded keystore.' ;;
    *) echo '::error::Could not open the uploaded keystore. Check ANDROID_KEYSTORE_BASE64 and ANDROID_KEYSTORE_PASSWORD.' ;;
  esac
  exit 1
fi
expected="$(printf '%s\n' "$report" | fingerprint)"
if [[ -z "$expected" ]]; then
  echo '::error::The signing certificate SHA-256 fingerprint could not be read.'
  exit 1
fi

if [[ "$ANDROID_BUILD_PROFILE" == preview ]]; then
  task=:app:assembleRelease
  output=android/app/build/outputs/apk/release/app-release.apk
  extension=apk
else
  task=:app:bundleRelease
  output=android/app/build/outputs/bundle/release/app-release.aab
  extension=aab
fi
run_gradle() {
  (cd android && ./gradlew --no-daemon -I ../.github/android-signing.init.gradle "$task")
}

run_preview_gradle() (
  local log delay
  local -a status
  log="$(mktemp "$RUNNER_TEMP/onedayone-gradle.XXXXXXXX")"
  trap 'rm -f -- "$log"' EXIT

  for delay in 15 30 0; do
    if run_gradle 2>&1 | tee "$log"; then
      return 0
    else
      status=("${PIPESTATUS[@]}")
    fi
    if (( status[1] != 0 )); then
      return "${status[1]}"
    fi
    if (( delay == 0 )) || ! grep -Fq "could not resolve plugin artifact 'org.gradle.toolchains.foojay-resolver-convention:" "$log"; then
      return "${status[0]}"
    fi
    echo "::warning::Could not resolve the Foojay Gradle plugin. Retrying in ${delay}s."
    sleep "$delay"
  done
)

if [[ "$ANDROID_BUILD_PROFILE" == preview ]]; then
  run_preview_gradle
else
  run_gradle
fi
test -s "$output"

if [[ "$extension" == apk ]]; then
  actual="$("$ANDROID_HOME/build-tools/37.0.0/apksigner" verify --print-certs "$output" | fingerprint)"
else
  jarsigner -verify "$output"
  actual="$(keytool -J-Duser.language=en -printcert -jarfile "$output" | fingerprint)"
fi
if [[ "$actual" != "$expected" ]]; then
  echo '::error::The build was not signed with the configured key.'
  exit 1
fi
mkdir -p android-artifact
cp "$output" "android-artifact/one-day-one-$ANDROID_BUILD_PROFILE-$ANDROID_VERSION_CODE.$extension"
