package com.nummivio.application.port;

import com.nummivio.domain.Entry;
import java.time.LocalDate;
import java.util.*;

/** Outbound boundary: all reads, locks and writes operate on one owner's ledger. */
public interface LedgerStore {
  Optional<UUID> lockRequest(UUID owner, UUID clientRequestId);

  /** Original posting identity and amount, captured under the transaction's row lock. */
  record Posted(String type, long amount, UUID walletId, UUID toWalletId, UUID categoryId, LocalDate date) {
    public Posted(String type,long amount,UUID walletId,UUID toWalletId,UUID categoryId){this(type,amount,walletId,toWalletId,categoryId,null);}
    public boolean sameBalanceFields(Entry entry) {
      return type.equals(entry.type()) && amount == entry.amount()
          && walletId.equals(entry.walletId()) && Objects.equals(toWalletId, entry.toWalletId());
    }
  }

  Posted lockPosted(UUID owner, UUID id);

  void validateReferences(UUID owner, Entry entry, UUID retainedCategory, Posted original);

  UUID write(UUID owner, UUID id, Entry entry);

  Map<String, Object> get(UUID owner, UUID id);

  List<Map<String, Object>> list(
      UUID owner,
      LocalDate from,
      LocalDate to,
      UUID wallet,
      UUID category,
      String search,
      String type,
      UUID tag);

  void delete(UUID owner, UUID id);
}
