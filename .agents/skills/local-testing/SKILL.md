---
name: local-testing
description: Choose and run Nummivio checks for Expo, Spring Boot, PostgreSQL, MCP, agent guides or release tooling. Use before verification, for worktree isolation, live tests, evidence collection and failed runs.
---

# Local testing

Start at the repository root in a clean shell. Use synthetic data. Keep production settings,
credentials, personal accounts and existing databases out of the run.

## Choose checks

Read only the relevant reference. Combine rows when a change spans components.

| Task | Procedure |
| --- | --- |
| Agent guides, plans, decisions, PR template or skills | Run `node --test scripts/agent-guides.test.cjs` from the root with Node 22 and Git. For workflows also run `actionlint` on the changed YAML |
| Client, backend, migrations, MCP or shared contract | [Focused tests by behavior](references/focused-checks.md), then the affected gates below |
| Category selection and archive | In `mobile`, run `npm run test:ui` and `npm run test:web`; match Vietnamese words across paths, keep archived history, reject unavailable posting categories, deduplicate budget groups and close only the top sheet on Escape |
| Concurrent checkout, local PostgreSQL or Metro ports | [Parallel checkouts](references/parallel-checkouts.md) |
| Web, native interactions or a plan's Live test | [Live scenarios and evidence](references/live-tests.md) |
| CI, deployment, release packaging or Android updater | [Delivery checks](references/delivery.md) |

## Prepare the app gates

Check `node -v` and `mvn -v`. Use Node 22, JDK 21 and Maven 3.9+. On macOS with multiple JDKs,
run `export JAVA_HOME="$(/usr/libexec/java_home -v 21)"` and recheck Maven. Use a non-root
account for embedded PostgreSQL. In `mobile`, run `npm ci` once per clean checkout or lockfile
change before either gate. It replaces dependencies, so avoid running it beside an active
Metro or test process in the same checkout.

## Verify

- **Client** — In `mobile`, run `npm run verify`. Inspect TypeScript, release, UI and web tests
  and the Expo exports to `dist/android`, `dist/ios` and `dist/web`. Exercise rendering, native
  permissions and gestures on the affected target.
- **Backend** — In `backend`, run `mvn -B verify -Dnummivio.mobileContract=true`. Inspect
  `target/surefire-reports` for failures and skips and check `target/backend.jar`. Confirm both
  tests in [LiveContractIntegrationTest](../../../backend/src/test/java/com/nummivio/LiveContractIntegrationTest.java)
  ran. Use the Maven entry point. It owns a random-port Spring server, embedded PostgreSQL,
  fixture secrets in `target/prod-test-secrets` and the [Node smoke test](../../../mobile/tests/live-contract-smoke.cjs)
  with the real API client and in-memory SecureStore. No Docker or external account is required.
- **Shared contracts** — Run both gates and exercise affected native, browser and MCP callers.
  Check older payloads, retries and access from a second account where applicable.

## Failure and handoff

Start at the first failing command. Check the installed lockfile for missing client modules.
For PostgreSQL startup, check the host architecture, non-root account and executable temp
directory. For a UI failure, inspect the current build, labels and screen before changing the
flow. Preserve assertions. Reproduce, fix regressions and rerun the focused case and affected gates.

Review results and the diff. Record the working directory, command, exit status, scenarios,
platform, baseline issues, evidence paths and skipped checks with reasons. Keep reviewed evidence
out of Git. Stop only processes and dispose of only profiles, test data and temporary files
created for this run.
