# JSON backup version 1
- GET /api/v1/backup downloads a consistent snapshot scoped to the bearer account.
- POST /api/v1/backup/restore accepts a version 1 snapshot and returns 204. This **replaces** the signed-in account's financial data in one transaction. Other accounts, credentials, tokens, locale and profile remain unchanged. Mobile clients must confirm destructive replacement and should invalidate all cached resource IDs after success because IDs are remapped.
- Unknown schema versions, missing arrays, malformed records, duplicate IDs, dangling or cross-snapshot references and invalid category hierarchies (cross-type relations, cycles or more than two levels) are rejected; a failed restore leaves existing financial data intact.
- Preserve the JSON as an opaque file; this is not an authentication token or encrypted backup. It contains personal financial information and should be stored securely.

Top-level JSON: `{version:1,wallets:[],categories:[],tags:[],transactions:[],transactionTags:[],budgets:[],goals:[],contributions:[],recurring:[]}`.

Arrays contain:
- wallets: id, name, type, openingBalance, icon, archived. SAVINGS terms also require bankName, rateBps, termMonths, startDate, maturityDate, principal and openRequestId. Closed terms require closeRequestId, closedDate and actualInterest. Restore checks funding, principal payout, interest and renewal links before replacement. Older ordinary wallets remain valid; legacy SAVINGS snapshots without term records are rejected.
- categories: id, name, type, icon, parentId, archived
- tags: id, name
- transactions: id, type, amount, walletId, toWalletId, categoryId, date, note, clientRequestId, createdAt, optional sortOrder and interestFor (settled term ID, remapped on restore)
- transactionTags: transactionId, tagId
- budgets: present only in older backups. Restore converts each legacy one-month budget into a plan whose single one-month term preserves the original month, limit and categories; an unnamed singleton keeps its category name/icon, otherwise plain defaults are used. Explicit invalid name/icon values fail validation before the ledger is replaced. New exports emit an empty `budgets` array.
- goals: id, name, targetAmount, targetDate, icon
- contributions: id, goalId, amount, date
- recurring: id, template (transaction write payload), frequency, nextDate, active, anchorDay

Required nullable fields must be present with null when empty. All dates use ISO format and all amounts are integer minor units.

`sortOrder` preserves manual order within a date. It must be a positive integer unique in that day's transactions. An absent or null value keeps the transaction unranked. Older v1 snapshots remain valid; snapshots containing ranks require a server that supports this field.

### Persistent budgets

Version 1 backups can optionally include `budgetPlans` (stable plan IDs) and `budgetPlanTerms` (month, onlyMonth, active, amount, name/icon and categoryIds). Restore remaps IDs and validates every effective interval and one-month exception against all plans before replacing the snapshot; a restored legacy one-month budget is a plan that owns only one-month terms. Older v1 backups without these arrays remain valid. New snapshots containing recurring plans require a server that supports these fields; older strict servers cannot restore them safely.
