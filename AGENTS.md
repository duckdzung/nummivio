# Nummivio

Nummivio tracks personal expenses in VND on Android, iOS and the web. Read the [local testing skill](.agents/skills/local-testing/SKILL.md) before choosing checks. See [architecture](docs/architecture.md), [API contract](docs/api-contract.md) and [backup schema](docs/backup.md) for behavior across components.

## Repository map

- `mobile/App.tsx` starts the Expo app. Screens live in `mobile/src/screens`. The client in `mobile/src/api.ts` routes demo requests to `demo.ts` in memory and live requests to Spring. Keep demo data isolated from network and SecureStore. Browser versions of platform code use the `.web` suffix, for example `sessionStore.web.ts`.
- `backend/src/main/java/com/nummivio` contains Spring Boot HTTP adapters in `delivery`, domain rules, application services, feature modules and JDBC adapters. PostgreSQL migrations live in `backend/src/main/resources/db/migration`. Derive ownership from the authenticated identity.
- `mobile/tests` and `backend/src/test` hold the checks. GitHub Actions runs separate backend and mobile jobs in `.github/workflows/ci.yml`. Native builds use `native-checks.yml`.

Keep money in integer VND. A transfer changes two balances and contributes zero to income and expense. Preserve archived history, retry idempotency and account isolation. Check both clients and the backend when changing a shared contract.

## Verification

Use Node 22, Java 21 and Maven 3.9+. Run `npm ci` in `mobile` before either gate. Use `npm start` there for Expo development and the [README](README.md) for local services.

| Directory | Gate |
| --- | --- |
| `mobile` | `npm run verify` |
| `backend` | `mvn -B verify -Dnummivio.mobileContract=true` |

Describe expected behavior and choose focused checks first. For larger work, plan phases and acceptance cases. Record durable design choices in the relevant docs. Run each affected gate and exercise user-visible changes on the updated app when feasible. Inspect results, screenshots and the diff. Investigate failures, fix regressions and rerun the affected checks.

Report commands, exit status, scenarios, evidence locations, baseline failures and blocked or skipped checks. Keep synthetic evidence outside Git. Update the testing skill when commands, fixtures or coverage change.
