# Nummivio architecture

## Product scope
The MVP is a mobile app for an individual user's ledger: onboarding/account; wallets; income, expense, transfer and reconciliation; categories/tags; recurring rules; monthly category budgets; savings goals + contributions; reports; account settings and CSV data portability. It does not initiate actual payments. Phase 2 excludes credit cards/debt, bank aggregation, OCR, AI, shared wallets and full offline sync. Currency MVP is VND.

## Boundaries
- React Native/Expo/TypeScript mobile app handles presentation, input and API interaction; no direct database access. Store access/refresh tokens securely; never persist a password. 
- Java 21 Spring Boot backend provides REST `/api/v1`, owns authorization and domain behavior. Domain rules and application services/ports are separated from HTTP and SQL adapters as a pragmatic modular monolith. PostgreSQL/Flyway migration history holds the authoritative record. Authenticated owner ID is derived from JWT, never trusted from client input.
- Docker Compose starts backend, Postgres and OpenTelemetry Collector. Mobile connects through an accessible API URL (local dev or HTTPS production). CI verifies backend/tests and mobile types/bundles.

## Money and data invariants
1. VND integer values, no floating-point money; checked positive amounts except signed adjustments. A transfer is one record with two distinct wallets: subtract source and add destination; neither income nor expense. Ledger balance = opening balance + signed inflows/outflows. Changes must stay owner-scoped and transactional.
2. Keep historical transactions after archiving a category or wallet. New transaction inputs must reference owner resources. Recurring generation must be unique for a rule/date and use owner timezone; repeat application retries should not double-book.
3. Budgets are calendar-month category limits. Reports include only income/expense totals, not internal transfers or reconciliation adjustments. Goal contributions earmark progress, not additional expense or actual payments.
4. The daily graph shows actual values, not a smoothed or fabricated trend; current total balance is a distinct metric from period totals. Money signed text and labels must remain legible without relying on color.
5. No production personal data in logs, fixtures, exported traces or sample screenshots. Secrets injected as environment variables; no service secrets in mobile JS.

## UX
Mibu-inspired editorial monochrome (not copied brand assets). White/black and muted grays; large labeled values, thin outline pills, simple line/bar visualization, flat transaction lists, emoji category label, one thumb-friendly circular add action. Bottom tabs: Tổng quan, Ví, +, Ngân sách, Báo cáo. Avatar leads to settings. Light and dark; Vietnamese currency `45.000 ₫`. Avoid relying on colors for meaning; preserve actual labels, 48px touch targets and safe areas. 

## Environment and production readiness
Use local Docker Compose only for development. Before a production launch, configure HTTPS and domain, managed backups with tested restore, secure random JWT secret rotation, production auth email/recovery, rate limits at the edge, sensitive-data review, incident monitoring and real device/store signing. Set sampling/export/retention based on privacy and budget. Do not expose Postgres or OTLP to the public internet. The dev OTLP collector is debug-only, not a production retention backend.

## Mobile interface decisions

- **Interrupted entries:** an unsaved live entry is held in memory only (`mobile/src/draft.ts`) and belongs to one user ID. It returns after a session expiry with the same `clientRequestId`, and is dropped on logout, in the demo, or when another account signs in.
- **App lock:** nothing mounts before the first unlock. Later locks cover the app and any open modal without unmounting them, so forms survive. Covered content is inert and hidden from assistive technology.
- **Undo after deletion:** the app posts the deleted entry again. The restored entry has a new ID and creation time. Retries reuse one request key. Undo is offered only while its wallets and category still accept entries; otherwise the app asks before deleting.
- **After an entry changes:** the ledger applies the server's reply locally and reloads only wallets. Reports and Plan reload when opened. A full load that overlaps a change is repeated, so it cannot hide a new entry. Entries created on the server, such as recurring ones, appear at the next full load.
- **Design tokens:** text sizes, spacing, radii and the 640 px content width live in `mobile/src/theme.tsx`.
