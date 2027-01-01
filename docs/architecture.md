# Nummivio architecture

## Product scope
The MVP is a mobile app for an individual user's ledger: onboarding/account; wallets; income, expense, transfer and reconciliation; categories/tags; recurring rules; monthly category budgets; savings goals + contributions; reports; account settings and CSV data portability. It does not initiate actual payments. Phase 2 excludes credit cards/debt, bank aggregation, OCR, AI, shared wallets and full offline sync. Currency MVP is VND.

## Boundaries
- React Native/Expo/TypeScript app for Android, iOS and web handles presentation, input and API interaction; no direct database access. Store access/refresh tokens securely; never persist a password.
- Java 21 Spring Boot backend provides REST `/api/v1`, owns authorization and domain behavior. Domain rules and application services/ports are separated from HTTP and SQL adapters as a pragmatic modular monolith. PostgreSQL/Flyway migration history holds the authoritative record. Authenticated owner ID is derived from JWT, never trusted from client input.
- The same backend serves [remote MCP](mcp.md) at `/mcp`. Its OAuth grants are separate from app JWT sessions. MCP tools use the existing REST operations with the owner and scopes from the grant.
- Docker Compose starts backend, Postgres and OpenTelemetry Collector. Mobile connects through an accessible API URL (local dev or HTTPS production). CI verifies backend/tests and mobile types/bundles.

## Tracing backend changes

Start at the matching controller in [delivery](../backend/src/main/java/com/nummivio/delivery). Follow the [application service](../backend/src/main/java/com/nummivio/application) to its [storage interface](../backend/src/main/java/com/nummivio/application/port) and the implementation in [infrastructure](../backend/src/main/java/com/nummivio/infrastructure).

| Operation | Call path | Transaction boundary |
| --- | --- | --- |
| Record or edit a transaction | `LedgerApi` → `RecordLedger` → `JdbcLedger` | Retry lookup or original row lock, reference checks, posting and tags |
| Change a budget | `BudgetPlanApi` → `BudgetPlans` → `JdbcBudgetPlans` | Owner lock, term changes and conflict checks |
| Add a contribution | `GoalApi` → `Goals` → `JdbcGoals` | Owner check, contribution and new goal total |
| Run due rules | `RecurringScheduler` → `RecurringRules.postIfDue` → `RecordLedger` and `JdbcRecurring` | One posting and date advance per candidate |
| Read a report | `ReportApi` → `JdbcReports` | One repeatable-read snapshot for all breakdowns |
| Restore a backup | `BackupApi` → `BackupReader` → `Backups` → `BackupRestore` → `JdbcBackups` | Serializable replacement after decoding, validation and ID remapping |

## Money and data invariants
1. VND integer values, no floating-point money; checked positive amounts except signed adjustments. A transfer is one record with two distinct wallets: subtract source and add destination; neither income nor expense. Ledger balance = opening balance + signed inflows/outflows. Changes must stay owner-scoped and transactional.
2. Keep historical transactions after archiving a category or wallet. New transaction inputs must reference owner resources. Recurring generation must be unique for a rule/date and use owner timezone; repeat application retries should not double-book.
3. Budgets are calendar-month category limits. Reports total income and expenses by transaction date within the selected period, including future-dated entries, and exclude transfers and reconciliation adjustments. Current wallet balances only include entries dated through today. Goal contributions earmark progress, not additional expense or actual payments.
4. The daily graph shows actual values, not a smoothed or fabricated trend; current total balance is a distinct metric from period totals. Money signed text and labels must remain legible without relying on color.
5. No production personal data in logs, fixtures, exported traces or sample screenshots. Secrets injected as environment variables; no service secrets in mobile JS.

## UX
Mibu-inspired editorial monochrome (not copied brand assets). White/black and muted grays; large labeled values, thin outline pills, simple line/bar visualization, flat transaction lists, emoji category label, one thumb-friendly circular add action. Bottom tabs: Tổng quan, Ví, +, Ngân sách, Báo cáo. Avatar leads to settings. Light and dark; Vietnamese currency `45.000 ₫`. Avoid relying on colors for meaning; preserve actual labels, 48px touch targets and safe areas. 

## Environment and production readiness
Use local Docker Compose only for development. Before a production launch, configure HTTPS and domain, managed backups with tested restore, secure random JWT secret rotation, production auth email/recovery, rate limits at the edge, sensitive-data review, incident monitoring and real device/store signing. Set sampling/export/retention based on privacy and budget. Do not expose Postgres or OTLP to the public internet. The dev OTLP collector is debug-only, not a production retention backend.

## Abuse limits

- **Where they live:** every request limit is in `RateLimits`, every row limit in `Quotas`. `app.auth-throttle.enabled` turns the request limits on; the `prod` profile does. Row limits always apply. Counters are in memory and reset on restart, so run one backend instance or move them to shared storage first.
- **By address:** loose, because mobile carriers put many people behind one address. An IPv6 /64 counts as one address. The key comes from `X-Real-IP` only when `APP_TRUST_REVERSE_PROXY=true`. Without it behind a proxy, all users share one address and block each other.
- **By account:** 8 failed sign-ins per account and address in 15 minutes, and 100 per account in an hour from anywhere. The second limit lets an attacker with many addresses block new sign-ins to one account for up to an hour. Sessions that are already signed in keep working. Unknown emails are limited the same way, so a limit does not reveal who has an account.
- **By user:** reads, writes, backups, restores and app downloads have separate limits. Creating entries has the highest one, because CSV import posts one entry per row.
- **Full counters:** a full table drops its oldest key. Refusing new keys would let random emails lock everyone out.
- **Sign-up:** open registration always confirms the email first, and production refuses to start in open mode without SMTP. Invite mode skips the code, because the invitation vouches for the person. A waiting sign-up is a row in `pending_registrations`, not an account, so nobody can reserve someone else's email. A code belongs to one sign-up ID, so a stranger's sign-up cannot be confirmed by mistake. One email can receive 5 sign-up messages an hour.
- **Password hashing:** at most four at a time. Each holds a database connection, and the pool has ten. Others wait up to 3 seconds, then get 503.
- **Rows per account:** 50,000 transactions and lower limits for the rest. A restore over a limit is refused before anything is deleted. An account keeps its 20 newest sessions.
- **Recurring entries:** each run takes one due rule per owner in turn, so one account cannot delay the others.

## Mobile interface decisions

- **Interrupted entries:** an unsaved entry is held in memory only (`mobile/src/draft.ts`) and belongs to one user ID. It returns after a session expiry with the same `clientRequestId`, and is dropped on logout or when another account signs in.
- **Session renewal:** a protected request that receives 401 triggers one shared refresh for concurrent requests using the same session. The client stores the rotated pair and retries the original request once. A definitive 401 ends the session; temporary refresh failures keep it for the next request. Logout clears the local session immediately and revokes a rotated token if a refresh was in flight.
- **App lock:** nothing mounts before the first unlock. Later locks cover the app and any open modal without unmounting them, so forms survive. Covered content is inert and hidden from assistive technology.
- **Undo after deletion:** the app posts the deleted entry again. The restored entry has a new ID and creation time. Retries reuse one request key. Undo is offered only while its wallets and category still accept entries; otherwise the app asks before deleting.
- **After an entry changes:** the ledger applies the server's reply locally and reloads only wallets. Reports and Plan reload when opened. A full load that overlaps a change is repeated, so it cannot hide a new entry. Entries created on the server, such as recurring ones, appear at the next full load.
- **Design tokens:** text sizes, spacing, radii and the 640 px content width live in `mobile/src/theme.tsx`.

## Web decisions

- **One codebase:** the browser runs the same screens as the phones. Platform differences live in file pairs such as `sessionStore.ts` and `sessionStore.web.ts`. Both files of a pair need the same extension, or Metro loads the native one.
- **Layout:** below 900 px the web app looks like the phone app. From 900 px a sidebar replaces the bottom tabs, and entries open in a panel on the right. From 1120 px that panel sits beside the page instead of over it. Breakpoints live in `mobile/src/layout.ts`.
- **Same origin:** the backend sends no CORS headers, so the page and `/api/v1` must share an origin. `mobile/metro.config.js` forwards the API in development.
- **Session:** tokens stay in `sessionStorage`. They survive a reload and end with the tab. Each tab signs in separately because the server rotates the refresh token on every use. Page scripts can read these tokens; an HttpOnly cookie would prevent that but needs backend support.
- **Leaving:** Escape and the browser's Back button close the top sheet, panel or page first. The browser asks before closing a tab with an unsaved entry.
- **Device features:** the web has no app lock. CSV and JSON exports download as files.
