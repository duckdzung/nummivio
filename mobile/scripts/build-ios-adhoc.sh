#!/usr/bin/env bash
set -euo pipefail
: "${IOS_CERTIFICATE_BASE64:?Missing distribution certificate}"
: "${IOS_CERTIFICATE_PASSWORD:?Missing certificate password}"
: "${IOS_PROVISION_PROFILE_BASE64:?Missing provisioning profile}"
: "${IOS_TEAM_ID:?Missing development team ID}"
: "${RUNNER_TEMP:?Requires dedicated build runner}"
umask 077
tmp="$(mktemp -d "$RUNNER_TEMP/nummivio-sign.XXXXXX")"
keychain="$tmp/signing.keychain-db"
profile_installed=""
profile_new=""
cleanup(){
  [ -z "$profile_installed" ] || rm -f "$profile_installed"
  security delete-keychain "$keychain" >/dev/null 2>&1 || true
  [ -z "$profile_new" ] || rm -f "$profile_new"
  rm -rf "$tmp"
}
trap cleanup EXIT
printf '%s' "$IOS_CERTIFICATE_BASE64" | base64 -D > "$tmp/cert.p12"
printf '%s' "$IOS_PROVISION_PROFILE_BASE64" | base64 -D > "$tmp/profile.mobileprovision"
security cms -D -i "$tmp/profile.mobileprovision" > "$tmp/profile.plist"
profile_uuid="$(python3 - "$tmp/profile.plist" <<'PY'
import os, plistlib, datetime, sys
p=plistlib.load(open(sys.argv[1],"rb"))
team=os.environ["IOS_TEAM_ID"]
assert team in p["TeamIdentifier"], "Provisioning profile team mismatch"
assert p["Entitlements"]["application-identifier"] == team+".app.nummivio.mobile", "Profile app ID mismatch"
assert p.get("ProvisionedDevices") and not p["Entitlements"].get("get-task-allow"), "Need registered-device distribution profile"
assert p["ExpirationDate"].replace(tzinfo=datetime.timezone.utc)>datetime.datetime.now(datetime.timezone.utc), "Profile expired"
print(p["UUID"])
PY
)"
mkdir -p "$HOME/Library/MobileDevice/Provisioning Profiles"
profile_installed="$HOME/Library/MobileDevice/Provisioning Profiles/$profile_uuid.mobileprovision"
cp "$tmp/profile.mobileprovision" "$profile_installed"
mkdir -p "$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles"
profile_new="$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles/$profile_uuid.mobileprovision"
cp "$tmp/profile.mobileprovision" "$profile_new"
kp="$(openssl rand -hex 32)"
security create-keychain -p "$kp" "$keychain"
security set-keychain-settings -lut 3600 "$keychain"
security unlock-keychain -p "$kp" "$keychain"
security import "$tmp/cert.p12" -P "$IOS_CERTIFICATE_PASSWORD" -A -t cert -f pkcs12 -k "$keychain"
security set-key-partition-list -S apple-tool:,apple: -s -k "$kp" "$keychain"
security list-keychains -d user -s "$keychain"
security find-identity -v -p codesigning "$keychain"
export PROFILE_UUID="$profile_uuid"
# Apply provisioning only to the app target; not to CocoaPods targets.
ruby -r xcodeproj -e '
p=Xcodeproj::Project.open("ios/Nummivio.xcodeproj")
t=p.targets.find {|x| x.name=="Nummivio"} or abort("Missing app target")
t.build_configurations.each do |cfg|
  next unless cfg.name == "Release"
  s=cfg.build_settings
  s["CODE_SIGN_STYLE"]="Manual"
  s["DEVELOPMENT_TEAM"]=ENV.fetch("IOS_TEAM_ID")
  s["CODE_SIGN_IDENTITY"]="Apple Distribution"
  s["PROVISIONING_PROFILE_SPECIFIER"]=ENV.fetch("PROFILE_UUID")
end
p.save'
python3 - "$tmp/ExportOptions.plist" <<'PY'
import os, plistlib, sys
plistlib.dump({
 "method":"release-testing", "teamID":os.environ["IOS_TEAM_ID"],"signingStyle":"manual",
 "signingCertificate":"Apple Distribution",
 "provisioningProfiles":{"app.nummivio.mobile":os.environ["PROFILE_UUID"]}
},open(sys.argv[1],"wb"))
PY
xcodebuild -workspace ios/Nummivio.xcworkspace -scheme Nummivio -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$tmp/Nummivio.xcarchive" archive
xcodebuild -exportArchive -archivePath "$tmp/Nummivio.xcarchive" -exportOptionsPlist "$tmp/ExportOptions.plist" -exportPath "$tmp/export"
ipa="$(find "$tmp/export" -maxdepth 1 -name '*.ipa' -print -quit)"
test -s "$ipa"
unzip -q "$ipa" -d "$tmp/check"
app="$(find "$tmp/check/Payload" -maxdepth 1 -name '*.app' -print -quit)"
codesign --verify --deep --strict "$app"
python3 - "$app/Info.plist" <<'PY'
import plistlib,sys,os
p=plistlib.load(open(sys.argv[1],"rb"))
assert p["CFBundleIdentifier"]=="app.nummivio.mobile"
assert p["CFBundleVersion"]==os.environ["NUMMIVIO_IOS_BUILD_NUMBER"]
print("IPA bundle and build number validated")
PY
mkdir -p ../release-assets/ios
cp "$ipa" "../release-assets/ios/nummivio-${NUMMIVIO_IOS_BUILD_NUMBER}.ipa"
cp ios/Podfile.lock ../release-assets/ios/Podfile.lock
(cd ../release-assets/ios && shasum -a 256 *.ipa > SHA256SUMS)
