# Android in-app updates (private)

Settings > Cập nhật ứng dụng checks the private HTTPS API while signed in. A newer signed APK is downloaded, checked (size, SHA-256, package, version, existing signer), then the Android installer asks for confirmation. Android may ask to allow installs from Nummivio. iOS is not supported by this mechanism.

## Release and publication

- Main creates private native artifacts only. An explicit stable version tag triggers the version-release workflow, which verifies exact-commit CI and Android/iOS artifacts and publishes the GitHub Release.
- After that workflow succeeds, **Publish Android in-app update** runs on the default main branch. It verifies the stable tag, successful exact-tag release run, latest published official release, and that APK, manifest, checksum and signer metadata match the immutable verified workflow artifact. It publishes only those two verified update files to Azure, using the existing main-only deployment environment and protected short-lived artifact token. No new signing keys, GitHub release, tag, or public download endpoint are created.
- For a retry or backfill, dispatch `android-update.yml` on main with `release_tag=vX.Y.Z`. The selected release must still be the latest official stable release and its verified Actions artifact must be available; do not substitute files from another commit.
- The server publisher checks hashes and metadata before creating an immutable version directory and atomically replacing the latest pointer. Exact retries are idempotent; lower versionCode or changed bytes for a published code are refused. Update files live under the separate root-owned /var/lib/nummivio-updates/android (not the application's writable state directory). Backend remains read-only; no service restart or database change is required. CI checks service read permissions, health, and anonymous manifest/download HTTP 401.
- Existing installed signed apps can discover the published build through the settings updater. Verify an actual signed-in older Android app can discover, download and install the update; this device-level test remains distinct from CI checks.

The owner can run `sudo scripts/publish-android-update.sh <verified-release-directory>` on the server only after verifying the APK against the official CI release (manual recovery). Never expose signing keys or authenticate update downloads anonymously.
