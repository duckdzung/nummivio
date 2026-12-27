#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../mobile"
command -v xcodebuild >/dev/null || { echo 'Install Xcode first.' >&2; exit 1; }
export EXPO_PUBLIC_API_URL=https://nummivio-api.eastasia.cloudapp.azure.com
export EXPO_PUBLIC_RELEASE_CHANNEL=production
export EXPO_PUBLIC_REGISTRATION_MODE=invite
export EXPO_PUBLIC_PASSWORD_RECOVERY_ENABLED=false
npm ci
node scripts/prepare-production.mjs
npx expo prebuild --platform ios --no-install --non-interactive
(cd ios && pod install)
echo 'Select your connected iPhone and Personal Team in Xcode if prompted.'
npx expo run:ios --configuration Release --device
