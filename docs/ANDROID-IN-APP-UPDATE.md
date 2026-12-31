# Android in-app updates (private)
 
The app must first be upgraded once using a signed production APK containing the updater. In Settings > Cập nhật ứng dụng, a signed-in user can check the private release channel, download the next compatible APK, and confirm the Android system installer. Android may ask to allow Nummivio as an installation source. iOS is not supported by this mechanism.

Only app users with a valid JWT can access the update manifest and APK. The app downloads from the configured production HTTPS host without following redirects, verifies the file size, SHA-256, package, version and existing signer, then opens the Android installer. The APK must be built with the existing production signing certificate and a monotonically increasing versionCode. Nothing installs silently.

## Publishing a release
1. A successful main Android production workflow emits the APK, SHA256SUMS, signer.txt, apk-info.txt and latest.properties in its private Actions artifact (no auto-created Git tag or GitHub Release).
2. Download the verified assets via authorized GitHub access. Check the signer identity and checksum against CI.
3. Transfer the release directory securely to the Azure VM as the operator and run `sudo scripts/publish-android-update.sh <directory>`. The operator owns all directories and files. The backend can only read them.
4. Deploy the new backend JAR through the usual tested rollout (including pre-deploy backup; no migrations for this feature). Check authentication: unauthenticated GET /api/v1/app-updates/android and /api/v1/app-updates/android/<code>/apk both return 401; an authorized app can read metadata and download exactly the published bytes.
5. Test a real-device upgrade from the prior signed binary to the new signed binary and confirm that login and existing data survive. Do not mark the feature live before completing this check.
 
The workflow generates the manifest automatically. It does not move secret signing credentials to the server or allow anonymous downloads. The release operator must securely mirror each tested release to the server; automate that upload separately with a least-privilege deployment channel if desired.
