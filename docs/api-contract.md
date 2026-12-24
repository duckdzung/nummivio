# Nummivio MVP API contract

Base path `/api/v1`. JSON camelCase, UUID strings, money as integer VND minor units (safe JS integers; max 9,000,000,000,000,000), dates ISO `YYYY-MM-DD`, timestamps ISO UTC. Bearer access token for every route except auth. Errors `{code,message}`. IDs generated server-side unless specified. All resources owner scoped. Responses are objects or arrays, not wrappers; 204 for deletion.

## Auth and settings
- POST `/auth/register` `{email,password,displayName}` -> `{accessToken,refreshToken,user:{id,email,displayName}}`
- POST `/auth/login` `{email,password}` -> same
- POST `/auth/refresh` `{refreshToken}` -> same
- POST `/auth/logout` `{refreshToken}` -> 204
- GET `/me` -> `{id,email,displayName,currency,locale,timezone}`; PATCH `/me` optional `{displayName,locale,timezone}`; DELETE `/me` -> 204 (confirmed account deletion). Default VND, vi, Asia/Ho_Chi_Minh. Password recovery: POST `/auth/forgot-password` `{email}` -> 202 (503 when disabled); POST `/auth/reset-password` `{token,newPassword}` -> 204. SMTP is optional; single-use 15-minute token is emailed, not returned or logged. Successful reset invalidates access/refresh sessions.

## Wallets and categories
- GET/POST `/wallets`; POST `{name,type,openingBalance,icon}`; wallet response `{id,name,type,openingBalance,balance,icon,archived}`. Types CASH,BANK,E_WALLET,SAVINGS,OTHER. PATCH `/wallets/{id}` `{name,type,icon,archived}`. Adjustment recorded by POST `/transactions` type ADJUSTMENT with signed amount. Wallet balance calculated from ledger; archive preserves history.
- GET/POST `/categories` `{name,type,icon,parentId?}`; response adds `id`, `archived`; type INCOME or EXPENSE. PATCH `/categories/{id}` optional fields including archived.
- GET/POST `/tags` `{name}` -> `{id,name}`; DELETE `/tags/{id}`.

## Transactions
- GET `/transactions?from=YYYY-MM-DD&to=YYYY-MM-DD&walletId=&categoryId=&q=&type=&tagId=` inclusive dates, optional filters; response array newest first. GET `/transactions/{id}`. POST `/transactions` `{type,amount,walletId,toWalletId?,categoryId?,date,note?,tagIds?,clientRequestId?}`; response `{id,type,amount,walletId,toWalletId,categoryId,date,note,tagIds,createdAt}`. Type EXPENSE, INCOME, TRANSFER, ADJUSTMENT (signed for adjustment only). PATCH `/transactions/{id}` full same fields except request id; DELETE `/transactions/{id}`. Transfer is a single atomic record, excluded from totals. ClientRequestId UUID for duplicate retry protection.
- GET/POST `/recurring` create `{transaction:{type,amount,walletId,toWalletId?,categoryId?,date,note?,tagIds?},frequency,nextDate,active}` -> `{id,transaction,frequency,nextDate,active}`; frequency WEEKLY, MONTHLY, YEARLY; PATCH `/recurring/{id}`, DELETE `/recurring/{id}`. Scheduler materializes due transaction once per date.

## Budgets and goals
- GET `/budgets?month=YYYY-MM`; POST `/budgets` `{categoryId,month,limit}` -> `{id,categoryId,month,limit,spent,remaining}`; PATCH `/budgets/{id}` `{limit}`; DELETE.
- GET `/goals`; POST `/goals` `{name,targetAmount,targetDate,icon}` -> `{id,name,targetAmount,targetDate,icon,savedAmount}`; PATCH `/goals/{id}` optional same; DELETE. POST `/goals/{id}/contributions` `{amount,date}` -> goal; GET `/goals/{id}/contributions` -> `[{id,amount,date}]`; DELETE `/goals/{id}/contributions/{contributionId}`. Contributions are earmarks, not new expense nor ledger movements.

## Reports
- GET `/reports/summary?from=&to=` -> `{income,expense,net,balance,byCategory:[{categoryId,amount}],byDay:[{date,income,expense}],byWallet:[{walletId,income,expense,balance}]}`; totals exclude transfer/adjustment. balance is present-day total; day bars only use real data.
- Export and import CSV handled by mobile via transaction list and idempotent create; no partial silent import, show per-row errors. JSON backup: GET `/backup` returns versioned owner-scoped data; POST `/backup/restore` accepts that snapshot and atomically replaces only the authenticated account’s financial records. The client must show preview and explicit confirmation before restoring; account profile and credentials are not included.
