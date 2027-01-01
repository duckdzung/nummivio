package com.nummivio.application.port;

import com.nummivio.application.Ledger.Filters;
import com.nummivio.application.Ledger.Move;
import com.nummivio.application.Ledger.Posting;
import com.nummivio.domain.Entry;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

/** Outbound boundary: all reads, locks and writes operate on one owner's ledger. */
public interface LedgerStore {
  Optional<UUID> lockRequest(UUID owner, UUID clientRequestId);

  /** Original posting identity and amount, captured under the transaction's row lock. */
  record Posted(String type, long amount, UUID walletId, UUID toWalletId, UUID categoryId) {
    public boolean sameBalanceFields(Entry entry) {
      return type.equals(entry.type())
          && amount == entry.amount()
          && walletId.equals(entry.walletId())
          && Objects.equals(toWalletId, entry.toWalletId());
    }
  }

  Posted lockPosted(UUID owner, UUID id);

  void validateReferences(UUID owner, Entry entry, UUID retainedCategory, Posted original);

  UUID insert(UUID owner, Entry entry);

  void update(UUID owner, UUID id, Entry entry);

  List<Posting> move(UUID owner, UUID id, Move move);

  Posting get(UUID owner, UUID id);

  List<Posting> list(UUID owner, Filters filters);

  void delete(UUID owner, UUID id);
}
