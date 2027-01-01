# 004 — Store transaction order separately from the date

**Status** — Accepted.

## Decision

Move a transaction before or after a same-day transaction from the same owner's ledger,
across wallets. The [API](../api-contract.md) accepts the anchor and direction; the server
assigns the order. Filters preserve the relative order of the entries they show.

## Rationale

Bank statements may give a sequence without reliable times. Editing dates or inventing
times to match that sequence would change the meaning of the recorded data. An anchor
also spares filtered or older clients from having to compute a rank.

## Consequences

Unranked entries still use the default creation order and appear before ranked entries on
the same day. Changing an entry's date resets its rank. [Backups](../backup.md) carry the
rank as an optional field, so older backups remain usable. Moves update one day's ranks
in a single transaction; integration tests cover filtered order, concurrent moves and restore.
