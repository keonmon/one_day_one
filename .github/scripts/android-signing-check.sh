#!/usr/bin/env bash
set -euo pipefail
if [[ ! "$ANDROID_VERSION_CODE" =~ ^[1-9][0-9]{0,9}$ ]] || (( ANDROID_VERSION_CODE > 2100000000 )); then
  echo '::error::Use a positive Android versionCode up to 2100000000.'
  exit 1
fi
for name in ANDROID_KEYSTORE_BASE64 ANDROID_KEYSTORE_PASSWORD ANDROID_KEY_ALIAS ANDROID_KEY_PASSWORD; do
  if [[ -z "${!name:-}" ]]; then
    echo "::error::Configure $name in the android-$ANDROID_BUILD_PROFILE GitHub environment."
    exit 1
  fi
done
