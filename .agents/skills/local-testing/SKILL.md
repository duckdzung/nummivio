---
name: local-testing
description: Verify Nummivio changes locally with focused tests, CI gates, the disposable mobile API smoke test, or native interactions and screenshots.
---

# Local testing

Start at the repository root. Use Node 22, npm, JDK 21 and Maven 3.9+. Check `node -v` and `mvn -v`. Maven must report Java 21. On macOS with multiple JDKs, run `export JAVA_HOME="$(/usr/libexec/java_home -v 21)"` and check again. Use a non-root account for embedded PostgreSQL.

Run `npm ci` in `mobile` once per clean checkout or lockfile change. Both CI jobs install this lockfile. Use a clean shell without production settings, credentials or personal data. Keep local environment files out of the test checkout.

## Choose checks by change

Run focused commands in the directory shown. Combine rows for changes spanning components.

| Change | Directory and command | CI job and expected behavior |
| --- | --- | --- |
| Ledger search and arithmetic | mobile · `npm run test:ui` | mobile · search respects filters, calculator uses exact integer VND |
| Category selection and archive | mobile · `npm run test:ui` and `npm run test:web` | Match Vietnamese words across paths, keep archived history, reject unavailable posting categories, deduplicate budget groups and close only the top sheet on Escape |
| Report category drill-downs | mobile · `npm run test:ui` | mobile · parent and child lists use the same period, wallet and type as the breakdown, including future-dated entries |
| API origins, session storage, update manifests | mobile · `npm run test:release` | mobile · reject unsafe URLs and malformed metadata, isolate sessions by origin |
| Error copy, drafts, undo, balance preview, session expiry | mobile · `npm run test:ui` | mobile · server text never reaches the user, a draft returns only to its owner, undo is offered only when the entry can be posted again |
| Web platform files, Escape and Back, keyboard amounts, layout widths | mobile · `npm run test:web` | mobile · platform file pairs share an extension, Escape and Back close the top layer first. Exercise the browser as below |
| Screens, navigation, assets | mobile · `npm run typecheck` then `npm run verify` | mobile · compile and bundle Android, iOS and web. Exercise affected interactions on a device as below |
| Persistent budget definitions, month exceptions and conflict intervals | backend · `mvn -B -Dtest=BudgetTimelineTest,FeatureIntegrationTest,BackupValidationTest test`; mobile · `node --test tests/budget-plan-client.test.cjs` | preserve historical limits, resolve distant months without creating records, validate backup/ownership, and route immediate/month-forward edits correctly |
| Money and category rules | backend · `mvn -B -Dtest=EntryTest,CategoryTreeTest test` | backend · validate entries and category hierarchy |
| Authentication, ledger, retries, backup | backend · `mvn -B -Dtest=ApiIntegrationTest test` | backend · enforce owner isolation, atomic restore and one entry per retry key |
| MCP tools, OAuth or metadata | backend · `mvn -B -Dtest=McpIntegrationTest test` | backend · exercise browser login and consent, PKCE, scoped tool calls, owner isolation and grant revocation against HTTP and PostgreSQL |
| Request limits, account quotas, session cap | backend · `mvn -B -Dtest=AbuseLimitsIntegrationTest,ReleaseSecurityTest test` | backend · guessing stops per account while the owner can still sign in, limits and quotas leave other accounts unaffected |
| Sign-up, email codes | backend · `mvn -B -Dtest=EmailVerificationIntegrationTest test`; mobile · `npm run test:ui` | both · no account before the code, five attempts, same answer for registered emails |
| Flyway, budgets, reports, recurring entries | backend · `mvn -B -Dtest=FeatureIntegrationTest test` | backend · preserve migrated budgets, count shared categories once and generate each occurrence once |
| Budget name and icon | backend · `mvn -B -Dtest=FeatureIntegrationTest test`; mobile · `npm run test:ui` | both · edit title/icon without reassigning categories, validate metadata, preserve old and new backups, reject invalid edits atomically |
| REST contract or mobile API client | backend · `mvn -B -Dtest=LiveContractIntegrationTest -Dnummivio.mobileContract=true test` | backend · reject anonymous requests and wrong invites, exercise registration, transfers, balances and account isolation; recover from a rejected saved access token and verify rotation and logout revocation |
| Native configuration or packaging | mobile · follow [native checks](../../../.github/workflows/native-checks.yml) on the matching host | android and ios · release branch pushes or manual dispatch. Check the APK or unsigned simulator build and run the affected native flow |

## CI gates

- In `mobile`, run `npm run verify`. It stops on the first failure. It runs TypeScript, the three Node suites and Expo exports to `dist/android`, `dist/ios` and `dist/web`. Inspect the test totals and all three export paths. Exports verify JS and assets. Native permissions, signing and rendering require a device check.
- In `backend`, run `mvn -B verify -Dnummivio.mobileContract=true`. Check `target/surefire-reports` for failures and skips and `target/backend.jar` for packaging. The property enables the live contract class. Confirm its two tests ran. It starts Spring on a random port with disposable PostgreSQL and fixture secrets in `target/prod-test-secrets`. It invokes `mobile/tests/live-contract-smoke.cjs` with the actual API client and in-memory SecureStore. Use the Maven entry point so the fixture owns its server and database. Docker and external accounts are unnecessary.
- For backend delivery changes, run `actionlint .github/workflows/ci.yml` and `bash -n scripts/deploy-backend-systemd.sh` from the repository root. Exercise deploy changes on an isolated Linux fixture or staging VM. An unavailable artifact or bad JAR checksum must leave the installed JAR and service intact. Check that a valid artifact installs with the existing permissions and passes readiness after restart.

## Native interactions

Use one fresh emulator or simulator with an empty profile, a current standalone build and no real account. Use a disposable checkout for native generation and test signing. Follow [native checks](../../../.github/workflows/native-checks.yml) for the build. For a run that signs in, build with the development API origin for the test target; see the [README](../../../README.md). Install the app on the isolated target with `adb -s SERIAL install APK_PATH` or `xcrun simctl install UDID APP_PATH`.

With Maestro installed and only the test target connected, run from `mobile` in a fresh temporary directory for evidence.

```sh
flow="$PWD/tests/signed-out-flow.yaml"
evidence=$(mktemp -d)
echo "$evidence"
(cd "$evidence" && maestro test "$flow")
```

The flow checks that a fresh launch stays on sign-in without a sample ledger. For ledger interactions, sign in to a disposable backend account with synthetic data and exercise the changed controls. Review screenshots for clipping, contrast and keyboard overlap. Repeat relevant states with large text, dark mode and a small screen. Check native Back and gestures where applicable.

For interactive development use `npm start` in `mobile` with a compatible Expo client. Use the [README](../../../README.md) for local live-mode setup in a dedicated development environment. Use fictional data and fixtures only.

## Web

Run `npm run web` in `mobile` and open `http://localhost:8081` with `EXPO_PUBLIC_API_URL` unset. Check a phone width, about 1000 px and about 1360 px, since the layout changes at 900 and 1120 px. For signed-in flows, run a disposable backend on port 8080, or point `NUMMIVIO_API_PROXY` at one. Create its database with UTF-8 encoding, because migration V5 fails on SQL_ASCII. For ledger flows, add an entry with the keyboard, edit, delete, undo, and close layers with Escape and Back. Creating the first wallet opens a new entry. Restoring a backup assigns new IDs, so a CSV exported earlier no longer matches.

For [production web delivery](../../../docs/web-cicd.md), run a clean Expo web export with `npx expo export --platform web --clear --output-dir dist/web-production` after the mobile gate. Supply the production release settings from `ci.yml` for packaging verification, or use a disposable API origin for browser interactions. Test `scripts/deploy-web-caddy.sh` in isolation: invalid archives preserve the live site, first install updates Caddy, later releases switch only the web target, and a failed readiness check restores the previous site.

## Failure and evidence

Check the first failure and rerun the focused case. For a missing mobile module, check the lockfile install. For PostgreSQL startup, check the host architecture, executable temporary directory and non-root account. For a UI failure, inspect the current build, accessibility labels and actual screen before changing the flow. Preserve assertions and report any missing target or skipped check.

Stop only processes started for the run. Dispose of the dedicated profile and temporary files you created. Keep reviewed evidence outside Git and redact sensitive values. Report the exact commands, exits, scenarios, platform, evidence paths and remaining gaps.
