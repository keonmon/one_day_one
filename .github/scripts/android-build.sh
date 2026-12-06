#!/usr/bin/env bash
set -euo pipefail
umask 077
export ANDROID_KEYSTORE_FILE="$(mktemp "$RUNNER_TEMP/onedayone-keystore.XXXXXXXX")"
trap 'rm -f -- "$ANDROID_KEYSTORE_FILE"' EXIT
printf '%s' "$ANDROID_KEYSTORE_BASE64" | base64 --decode > "$ANDROID_KEYSTORE_FILE"
unset ANDROID_KEYSTORE_BASE64
export LANG=C.UTF-8
fingerprint() {
  sed -nE 's/.*(SHA256: |SHA-256 digest: )([[:xdigit:]:]+).*/\2/p' | tr -d ':' | tr '[:upper:]' '[:lower:]'
}
expected="$(keytool -J-Duser.language=en -list -v -keystore "$ANDROID_KEYSTORE_FILE" -alias "$ANDROID_KEY_ALIAS" -storepass:env ANDROID_KEYSTORE_PASSWORD | fingerprint)"
test -n "$expected"

if [[ "$ANDROID_BUILD_PROFILE" == preview ]]; then
  task=:app:assembleRelease
  output=android/app/build/outputs/apk/release/app-release.apk
  extension=apk
else
  task=:app:bundleRelease
  output=android/app/build/outputs/bundle/release/app-release.aab
  extension=aab
fi
(cd android && ./gradlew --no-daemon -I ../.github/android-signing.init.gradle "$task")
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
