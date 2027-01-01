# Focused checks

Start with the row matching the behavior. Run commands inside the named directory after the
[app setup](../SKILL.md). Each row describes the expected result. Exercise user-visible changes
with the [live test guide](live-tests.md).

| Change | Directory and command | CI job and expected behavior |
| --- | --- | --- |
| Ledger search and arithmetic | mobile · `npm run test:ui` | mobile · search respects filters, calculator uses exact integer VND |
| Category selection, management and archived history | mobile · `npm run test:ui` and `npm run test:web` | mobile · search both Vietnamese names in either order, choose only active leaves for new entries, preserve archived history and avoid duplicate budget scopes. In the browser, create a child from a draft, cancel a nested edit with Escape, then archive and restore in settings |
| Report category drill-downs | mobile · `npm run test:ui` | mobile · parent and child lists use the same period, wallet and type as the breakdown, including future-dated entries |
| API origins, session storage, update manifests | mobile · `npm run test:release` | mobile · reject unsafe URLs and malformed metadata, isolate sessions by origin |
| Error copy, drafts, undo, balance preview, session expiry | mobile · `npm run test:ui` | mobile · server text never reaches the user, a draft returns only to its owner, undo is offered only when the entry can be posted again |
| Web platform files, Escape and Back, keyboard amounts, layout widths | mobile · `npm run test:web` | mobile · platform file pairs share an extension, Escape and Back close the top layer first. Exercise the browser using the live test guide |
| Screens, navigation, assets | mobile · `npm run typecheck` then `npm run verify` | mobile · compile and bundle Android, iOS and web. Exercise affected interactions on a device using the live test guide |
| Persistent budget definitions, month exceptions and conflict intervals | backend · `mvn -B -Dtest=BudgetTimelineTest,FeatureIntegrationTest,BackupValidationTest test`<br>mobile · `node --test tests/budget-plan-client.test.cjs` | preserve historical limits, resolve distant months without creating records, reject dangling backup references before storage, check ownership, and route immediate/month-forward edits correctly |
| Money and category rules | backend · `mvn -B -Dtest=EntryTest,CategoryTreeTest test` | backend · validate entries and category hierarchy |
| Authentication, ledger, retries, backup | backend · `mvn -B -Dtest=ApiIntegrationTest test` | backend · enforce owner isolation, atomic restore and one entry per retry key |
| MCP tools, OAuth or metadata | backend · `mvn -B -Dtest=McpIntegrationTest test` | backend · exercise browser consent, PKCE, scoped tools, owner isolation, expired access, refresh rotation and replay, concurrent refresh, cleanup and grant revocation against HTTP and PostgreSQL |
| Request limits, account quotas, session cap | backend · `mvn -B -Dtest=AbuseLimitsIntegrationTest,ReleaseSecurityTest test` | backend · guessing stops per account while the owner can still sign in, limits and quotas leave other accounts unaffected |
| Sign-up, email codes | backend · `mvn -B -Dtest=EmailVerificationIntegrationTest test`<br>mobile · `npm run test:ui` | both · no account before the code, five attempts, same answer for registered emails |
| Flyway, budgets, reports, recurring entries | backend · `mvn -B -Dtest=FeatureIntegrationTest test` | backend · preserve migrated budgets, count shared categories once, distinguish omitted and null goal fields, and generate each occurrence once |
| Budget name and icon | backend · `mvn -B -Dtest=FeatureIntegrationTest test`<br>mobile · `npm run test:ui` | both · edit title/icon without reassigning categories, validate metadata, preserve old and new backups, reject invalid edits atomically |
| REST contract or mobile API client | backend · `mvn -B -Dtest=LiveContractIntegrationTest -Dnummivio.mobileContract=true test` | backend · reject anonymous requests and wrong invites, exercise registration, transfers, balances and account isolation. Recover from a rejected saved access token and verify rotation and logout revocation |
| Native configuration or packaging | mobile · follow [native checks](../../../../.github/workflows/native-checks.yml) on the matching host | android and ios · release branch pushes or manual dispatch. Check the APK or unsigned simulator build and run the affected native flow |
| Recurring schedules | backend · `mvn -B -Dtest=RecurrenceTest,FeatureIntegrationTest test` | backend · check calendar boundaries and one generated entry per occurrence |
| Update download and metadata | backend · `mvn -B -Dtest=AppUpdatesApiTest test`<br>mobile · `npm run test:release` | both · verify the update API and client manifest checks |

For a shared API change, start with the affected endpoint test and the live client contract.
The [smoke test](../../../../mobile/tests/live-contract-smoke.cjs) checks
`NUMMIVIO_TEST_FIXTURE` and a loopback origin. Let Maven supply them. Keep the isolation checks
when adding scenarios. Use a fresh request key for a new transaction and the same key for its retry.
