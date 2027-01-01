# Nummivio API contract (v0.1.2)

Base path `/api/v1`. JSON camelCase, UUID strings, money as integer VND minor units (safe JS integers; max 9,000,000,000,000,000), dates ISO `YYYY-MM-DD`, timestamps ISO UTC. Bearer access token for every route except auth. Errors `{code,message}`. IDs generated server-side unless specified. All resources owner scoped. Responses are objects or arrays, not wrappers; 204 for deletion.

## Limits
- 429 `TOO_MANY_REQUESTS` with `Retry-After` in seconds when a request limit is reached. 503 with `Retry-After` when sign-ins are saturated. 409 `CONFLICT` with a Vietnamese message when an account reaches a row limit. A retried `clientRequestId` still returns the existing entry at that limit.
- The proxy accepts bodies up to 32 KB for auth, 20 MB for `/backup/restore` and 256 KB elsewhere. Search text is at most 200 characters, and icons at most 64.

## Auth and settings
- POST `/auth/register` `{email,password,displayName}` -> `{accessToken,refreshToken,user:{id,email,displayName}}`. With email verification on, it answers 202 `{verificationId}` instead, emails a six-digit code and creates no account. The answer is the same when the email is already registered; its owner gets a notice without a code. Call it again for a new code, which has a new ID.
- POST `/auth/verify-email` `{verificationId,code}` -> same session as register. A code lasts 15 minutes and five attempts, and works only with its own ID. Every refusal is 400 `Invalid or expired verification code`.
- POST `/auth/login` `{email,password}` -> same
- POST `/auth/refresh` `{refreshToken}` -> same. The access token lasts 15 minutes. A refresh token lasts 30 days from issuance and is replaced on every successful refresh. Used, expired or revoked refresh tokens return 401.
- POST `/auth/logout` `{refreshToken}` -> 204. Revokes the supplied refresh token; no bearer token is required.
- GET `/me` -> `{id,email,displayName,currency,locale,timezone}`; PATCH `/me` optional `{displayName,locale,timezone}`; DELETE `/me` -> 204 (confirmed account deletion). Default VND, vi, Asia/Ho_Chi_Minh. Password recovery: POST `/auth/forgot-password` `{email}` -> 202 (503 when disabled); POST `/auth/reset-password` `{token,newPassword}` -> 204. SMTP is optional; single-use 15-minute token is emailed, not returned or logged. Successful reset invalidates access/refresh sessions.

## Wallets and categories
- GET/POST `/wallets`; POST `{name,type,openingBalance,icon}`; wallet response `{id,name,type,openingBalance,balance,icon,archived}`. Types CASH,BANK,E_WALLET,SAVINGS,OTHER. PATCH `/wallets/{id}` `{name,type,icon,archived}`. Adjustment recorded by POST `/transactions` type ADJUSTMENT with signed amount. Wallet balance calculated from ledger; archive preserves history.
- GET/POST `/categories` `{name,type,icon,parentId?}`; response adds `id`, `archived`; type INCOME or EXPENSE. PATCH `/categories/{id}` optional fields including archived. Omitted parentId preserves it, explicit null detaches to standalone. Maximum two levels; a child must belong to an active root of the same type and owner. A root with any child is a group, not a selectable posting category; standalone legacy roots remain selectable leaves. Groups with active children cannot be archived; archive/move children first. Active recurring rules referencing a leaf prevent promotion to a group or archival until updated/paused. Historical transactions retain their category IDs; edits may retain the historical category. New account starter category metadata does not create wallets or transactions.
- GET/POST `/tags` `{name}` -> `{id,name}`; DELETE `/tags/{id}`.

## Transactions
- GET `/transactions?from=YYYY-MM-DD&to=YYYY-MM-DD&walletId=&categoryId=&q=&type=&tagId=` inclusive dates, optional filters; category filter on a root includes direct historical postings and its children, while a leaf matches exactly. Keyword search matches Vietnamese text without requiring diacritics; response array newest first. GET `/transactions/{id}`. POST `/transactions` `{type,amount,walletId,toWalletId?,categoryId?,date,note?,tagIds?,clientRequestId?}`; response `{id,type,amount,walletId,toWalletId,categoryId,date,note,tagIds,createdAt}`. Type EXPENSE, INCOME, TRANSFER, ADJUSTMENT (signed for adjustment only). PATCH `/transactions/{id}` full same fields except request id; DELETE `/transactions/{id}`. Transfer is a single atomic record, excluded from totals. ClientRequestId UUID for duplicate retry protection.
- GET/POST `/recurring` create `{transaction:{type,amount,walletId,toWalletId?,categoryId?,date,note?,tagIds?},frequency,nextDate,active}` -> `{id,transaction,frequency,nextDate,active}`; frequency WEEKLY, MONTHLY, YEARLY; PATCH `/recurring/{id}`, DELETE `/recurring/{id}`. Scheduler materializes due transaction once per date.

## Budgets and goals
- GET `/goals`; POST `/goals` `{name,targetAmount,targetDate,icon}` -> `{id,name,targetAmount,targetDate,icon,savedAmount}`; PATCH `/goals/{id}` optional same; DELETE. POST `/goals/{id}/contributions` `{amount,date}` -> goal; GET `/goals/{id}/contributions` -> `[{id,amount,date}]`; DELETE `/goals/{id}/contributions/{contributionId}`. Contributions are earmarks, not new expense nor ledger movements.

## Reports
- GET `/reports/summary?from=&to=` -> `{income,expense,net,balance,byCategory:[{categoryId,amount}],byParentCategory:[{categoryId,amount}],byDay:[{date,income,expense}],byWallet:[{walletId,income,expense,balance}]}`; byCategory is the direct posting breakdown; byParentCategory rolls each expense into exactly one top-level root or standalone category. Do not add the two projections together. Totals exclude transfer/adjustment. balance includes every entry, whatever its date; day bars only use real data.
- Export and import CSV handled by mobile via transaction list and idempotent create; no partial silent import, show per-row errors. JSON backup: GET `/backup` returns versioned owner-scoped data; POST `/backup/restore` accepts that snapshot and atomically replaces only the authenticated account’s financial records. The client must show preview and explicit confirmation before restoring; account profile and credentials are not included.

### Persistent monthly budgets

A monthly plan has a stable ID and effective-dated definitions; browsing later months never inserts a monthly row. The app always creates monthly plans. One shared limit applies to the union of its selected categories: parent budgets include direct historical postings and descendants exactly once; leaf budgets match the leaf; transfers are excluded. New selections cannot contain both an ancestor and descendant or an exact duplicate category. Distinct parent/leaf budgets may overlap, so their remaining amounts are not additive. Previously stored archived membership and overlap induced by later regrouping remain valid to preserve history.

- `GET /budget-plans?month=YYYY-MM`: active recurring plans for the requested month, each with `id`, `planId`, `kind:"MONTHLY"`, name, icon, categoryIds, limit, spent and remaining. Any expense in the selected month counts toward spent, whatever its date; wallet arithmetic is unchanged.
- `POST /budget-plans`: month (effective start), name, icon, limit and categoryIds. Future months inherit the rule until a new base term or stop.
- `PATCH /budget-plans/{id}/periods/{month}`: same editable fields (omitted fields preserve current values) plus required `apply:"MONTH"|"FUTURE"`. MONTH creates/replaces an exception for this month only; FUTURE applies immediately in this month and onward until an explicitly scheduled later revision. Future exceptions remain independent. Earlier months never change.
- `DELETE /budget-plans/{id}/periods/{month}?apply=MONTH|FUTURE`: skip this month or explicitly end the plan from this month, including future terms. Neither operation deletes transactions.
- A category cannot have two exact allocation scopes active for the same month (including future intervals). Parent/child overlaps between different budgets remain possible and must not be double-counted in aggregate. All changes are owner-scoped. No rollover by default.

One-month budgets are retired. Legacy `/budgets` records were migrated into plans whose single one-month term preserves the original month, limit, identity and categories, and the `/budgets` endpoints and the conversion route were removed; old clients get 404 and must upgrade to view or edit budgets. The API rejects overlapping writes from any client rather than silently double-counting.
