# Nummivio agent guide

Nummivio tracks personal expenses in integer VND on Android, iOS and web. Expo talks to a
Spring Boot API backed by PostgreSQL. The app records money movements. It never moves funds.

## Start here

1. Check `git status --short --branch` and the relevant diff. Preserve other work, including
   untracked files. Never copy a checkout's secrets, database, backups or signed builds.
2. Trace the affected behavior from caller to storage and tests. Read the relevant
   [architecture](docs/architecture.md), [decisions](docs/decisions/README.md) and contract below.
   Resolve unclear requirements with the user before changing the affected behavior.
3. Describe the expected result and the smallest check that proves it. Read
   [local-testing](.agents/skills/local-testing/SKILL.md) before choosing checks.
   For a small fix, put the change and verification in chat. For a larger change, use the
   [plan template](docs/plans/TEMPLATE.md) and share the local path.
4. Implement one testable phase at a time. Run focused cases, then the affected gates.
   Review the diff, test reports and any screenshots before handing off.

## Commands

Use Node 22, Java 21 and Maven 3.9+. Run `npm ci` in `mobile` once per clean checkout or
lockfile change before either app gate. The backend contract runs the real mobile API client.

| Directory | Command | Purpose |
| --- | --- | --- |
| Root | `node --test scripts/agent-guides.test.cjs` | Check the agent guides and local file rules with Node and Git |
| `mobile` | `npm start` or `npm run web` | Start Expo for [local development](README.md) |
| `mobile` | `npm run typecheck`, `npm run test:ui`, `npm run test:web`, `npm run test:release` | Focused client checks |
| `mobile` | `npm run verify` | Client gate including Android, iOS and web exports |
| `backend` | `mvn -B -Dtest=EntryTest,CategoryTreeTest test` | Focused domain checks |
| `backend` | `mvn -B verify -Dnummivio.mobileContract=true` | Server gate including the live client contract and JAR |

[CI](.github/workflows/ci.yml) verifies the two app gates. [Native checks](.github/workflows/native-checks.yml)
compile Android and iOS separately. [Guide checks](.github/workflows/agent-guides.yml) run independently.
A push to `main` can deploy changes. Get explicit authorization before committing, pushing,
tagging, deploying or writing to an external service, including GitHub.

## Working efficiently

Search symbols and their callers with `rg -n`. Group independent lookups. For unfamiliar code
use this brief for a read-only explorer when delegation is available and authorized, or follow
it locally. Read the relevant implementations before making decisions.

```text
Map the requested behavior and each claim to file:line.
Trace entry points, state changes, error paths and persistence.
List affected tests, fixtures and contracts. Flag missing coverage.
Return evidence only. Do not edit files.
```

## Repository map

| Area | Start here | Follow through |
| --- | --- | --- |
| Expo | [App.tsx](mobile/App.tsx) | [Screens](mobile/src/screens), transaction editor, [ledger state](mobile/src/ledger.ts), [theme](mobile/src/theme.tsx) and [layout](mobile/src/layout.ts) |
| Client contract | [ApiClient](mobile/src/api.ts) | [Session storage](mobile/src/sessionStore.ts), [browser storage](mobile/src/sessionStore.web.ts), [Metro proxy](mobile/metro.config.js) and [REST API](docs/api-contract.md) |
| Spring | [Java root](backend/src/main/java/com/nummivio) | `delivery` handles HTTP, `domain` holds rules, `application` defines use cases and ports, `infrastructure` implements JDBC and security |
| Planning and reports | [API contract](docs/api-contract.md) and [backup format](docs/backup.md) | Trace the route to its handler and JDBC queries. Check affected budget periods, recurring entries and report filters |
| Agent access to the ledger | [MCP](backend/src/main/java/com/nummivio/mcp) | OAuth, tool definitions, REST dispatch and [supported operations](docs/mcp.md) |
| Database | [Flyway migrations](backend/src/main/resources/db/migration) | Add a migration for schema changes. Preserve applied versions and test existing data |
| Tests | [Node and Maestro](mobile/tests), [JUnit](backend/src/test/java/com/nummivio) | [Live contract](backend/src/test/java/com/nummivio/LiveContractIntegrationTest.java) launches the [client smoke test](mobile/tests/live-contract-smoke.cjs) |
| Delivery | [Workflows](.github/workflows), [scripts](scripts), [infra](infra) | [Backend](docs/backend-cicd.md), [web](docs/web-cicd.md) and [versioned releases](docs/VERSION-RELEASE.md) |

## Conventions

- Keep amounts exact. A transfer changes two distinct wallet balances once and adds zero to
  income and expenses. Adjustments affect balances only. Preserve archived history and the
  original `clientRequestId` on retry. Generate each recurring occurrence once per rule and date.
- Derive ownership from the authenticated identity on every read and write. Keep MCP grants
  separate from app sessions and enforce scopes. Validate backups before replacing any data.
  A rejected restore must leave the ledger intact.
- For shared contract changes, trace the Expo native and web callers, Spring handlers, MCP
  tools and backup readers as applicable. Keep older installed clients working. Update the
  relevant contract and run both app gates.
- Use the [Clarity 02 guide](docs/ux-clarity-02.md), design tokens and Vietnamese labels.
  Keep amounts legible without color. Preserve keyboard, Back and screen reader behavior.
  Keep each `.web` override and its native file on the same extension.
- Prefer names that explain intent. Comment non-obvious invariants and workarounds.
  Keep credentials, actual ledger data and personal identifiers out of code, logs and evidence.
  Every `EXPO_PUBLIC_` value is visible to the client.

## Documentation and handoff

- Keep implementation plans in `docs/plans/NNN-feature.md` and reviewed synthetic evidence in
  `docs/evidence/NNN/` or a private temporary directory. Only the plan template enters Git.
  Record durable choices in the [decision index](docs/decisions/README.md).
- Exercise user-visible changes on the updated app when feasible. Record scenarios by platform,
  including failures and skips. Fix regressions, rerun affected checks and update the testing
  skill when commands, fixtures or coverage change.
- Report what changed, assumptions, exact commands and exit status, baseline failures,
  evidence paths and remaining gaps. See [Contributing](CONTRIBUTING.md) for branches and review.
  Use [create-pr](.agents/skills/create-pr/SKILL.md) for a requested PR draft, creation or update.
