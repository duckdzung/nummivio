# JSON backup version 1
- GET /api/v1/backup downloads a consistent snapshot scoped to the bearer account.
- POST /api/v1/backup/restore accepts a version 1 snapshot and returns 204. This **replaces** the signed-in account's financial data in one transaction. Other accounts, credentials, tokens, locale and profile remain unchanged. Mobile clients must confirm destructive replacement and should invalidate all cached resource IDs after success because IDs are remapped.
- Unknown schema versions, missing arrays, malformed records, duplicate IDs, dangling or cross-snapshot references and invalid category hierarchies (cross-type relations, cycles or more than two levels) are rejected; a failed restore leaves existing financial data intact.
- Preserve the JSON as an opaque file; this is not an authentication token or encrypted backup. It contains personal financial information and should be stored securely.

Top-level JSON: `{version:1,wallets:[],categories:[],tags:[],transactions:[],transactionTags:[],budgets:[],goals:[],contributions:[],recurring:[]}`.

Arrays contain:
- wallets: id, name, type, openingBalance, icon, archived
- categories: id, name, type, icon, parentId, archived
- tags: id, name
- transactions: id, type, amount, walletId, toWalletId, categoryId, date, note, clientRequestId, createdAt
- transactionTags: transactionId, tagId
- budgets: id, categoryIds (nonempty list), legacy categoryId (singleton ID or null for shared budgets), month (first day ISO date), limit, nullable name and icon (optional presentation only). Legacy v1 backups with only categoryId or without name/icon are accepted; full membership and supplied presentation metadata are preserved on round-trip. Explicit invalid name/icon values fail validation before the ledger is replaced. The new fields extend v1 for newer servers; older servers that do not recognize them may reject an export from a newer server.
- goals: id, name, targetAmount, targetDate, icon
- contributions: id, goalId, amount, date
- recurring: id, template (transaction write payload), frequency, nextDate, active, anchorDay

Required nullable fields must be present with null when empty. All dates use ISO format and all amounts are integer minor units.

### Persistent budgets

Version 1 backups can optionally include `budgetPlans` (stable plan IDs) and `budgetPlanTerms` (month, onlyMonth, active, amount, name/icon and categoryIds). Restore remaps IDs, validates every effective interval and one-month exception against other plans and existing one-month budgets before replacing the snapshot. Older v1 backups without these arrays remain valid. New snapshots containing recurring plans require a server that supports these fields; older strict servers cannot restore them safely.
