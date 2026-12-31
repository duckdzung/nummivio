# Security upgrade candidate — 27 Dec 2026
- Base: v0.1.15 release source; UI, mobile, assets and animations unchanged.
- Spring Boot 4.2.1, Spring Framework 7.1.1, Spring Security 7.2.1, Tomcat 11.0.30. Use BOM-managed patched Jackson 2.21.9, Jackson 3.1.9, PostgreSQL JDBC 42.7.15, Log4j 2.26.1 and OpenTelemetry 1.68.0. Jackson 2 compatibility module intentionally preserves existing wire format; migrate to Jackson 3 separately.
- Runtime OSV scan: 120 Maven packages, zero reported advisories on 27 Dec 2026. Not a guarantee of absence of vulnerabilities. Source: https://spring.io/security/cve-2026-59414/ and https://spring.io/security/cve-2026-59282/.
- Maven verify 34/34 tests passed, including actual mobile ApiClient with disposable PostgreSQL under prod profile; separate focused rerun 2/2, including new unauthenticated/invalid bearer access regression. 35 distinct test cases passed. No native UI change; no APK produced.
- Caddy candidate config locally validated: TLS, 32KB auth body limit, 20MB API body limit, overwrites X-Real-IP, default deny outside API and readiness; existing Azure NSG only 80/443 for public web.
- Azure current database: pre-upgrade pg_dump restored to disposable separate DB; users, wallets, transactions counts all matched 0, all six Flyway migrations matched. Root-only local backup retained. Original production jar remains active, public healthz works; public API not yet opened.
- JAR SHA256 f08db5d6fcbd68b6d13934ad0fa13c7c53f990245ffd95b64d39cdd45b468422.
- Before production data: retain rollback artifact and Caddy config, test readiness on VM, check unauthorized API response, maintain closed registration or restricted first-owner invite, confirm encrypted off-host backup/restore, native sign/acceptance. SMTP recovery disabled until configured. No unapproved paid resources.

## Private Android CI distribution
- Production environment uses `EXPO_PUBLIC_API_URL=https://nummivio-api.eastasia.cloudapp.azure.com`, restricts deployment to main; no secret or invite is compiled into the app.
- Main changes trigger the verified Android production workflow. It runs backend tests (including the real mobile contract), checks the production endpoint and signing material, allocates the monotonic version code, builds ARM64 release APK, checks certificate fingerprint/zip alignment/application ID, then uploads the signed APK and verification metadata as a private GitHub Actions artifact. No GitHub Release or Git tag is created automatically. Download the artifact from the corresponding trusted workflow run.
- Required first-time setup: stable Android release keystore and passwords in GitHub production environment secrets; public signer fingerprint in its variable. Retain an encrypted owner-controlled offline copy. No debug signer for production. No automatic replacement of old APK or uninstall.
- Backend CI publishes a verified JAR artifact to the private repository, not an unapproved cloud credential. The production VM must receive the tested update and be externally verified before distributing an APK. For CI/CD later use scoped Azure workload identity federation, not a permanent password or broad subscription Contributor.
- Launch gates: first owner registration with a controlled invite, auth checks on the deployed patch, off-device encrypted backups, and production-signing setup. A health endpoint alone does not mean the data API is ready.

## iOS without paid developer membership
- The initial main-branch iOS CI built an unsigned simulator app for this same HTTPS configuration. Simulator is now optional; see physical iPhone CI release below. Manual ad-hoc mode is retained but needs paid Apple Developer membership and registered-device provisioning.
- Personal device: sign into Xcode with an Apple Account, connect the owner's iPhone and choose the Personal Team under Signing & Capabilities. Run `bash scripts/run-ios-personal.sh` from the repo; Xcode may need device trust and periodic reprovisioning. No App Store upload or paid enrollment.

## Azure production verification (27 Dec 2026, 08:07 ICT)
- Live deployment used exact CI run 52033739488 artifact 17945152079 from main commit 8d3bd218efedf4080c28f263b6bbbc027697a0b1. ZIP SHA256 matches the Actions artifact digest; deployed JAR SHA256 `42f53ed2d8b62a8505d272b96e8c33487a3df3070b312508396cf0b75c0a0ede`.
- HTTPS readiness returns 200 UP externally, unauthenticated transactions/wallets/backup/me and forged token return 401, non-API actuator route returns 404. Caddy only exposes web ports 80/443; database and backend ports bind loopback. Registration remains closed until the owner is onboarded. No secrets are included in source.
- Root-only pg_dump and rollback artifact retained on VM; the one-time private transfer storage account was removed after verification. Off-device encrypted backup is still required before storing real financial data.

## Physical iPhone CI release
- Default iOS production workflow now builds for `iphoneos` (ARM64, Release) and explicitly verifies the platform and bundle ID. Artifact is labeled `nummivio-device-unsigned.ipa` and is not installable until signed with Apple-provided provisioning for the device. Simulator is optional, not the default. Paid ad-hoc signing remains opt-in only; free Personal Team installation uses Xcode on the owner's connected Mac and device.
