package com.nummivio.application;

import com.nummivio.application.port.LedgerStore;
import com.nummivio.domain.Entry;
import java.time.LocalDate;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The posting workflow is independent of SQL and HTTP. Atomicity includes tag writes and transfers.
 */
@Service
@Transactional
public class RecordLedger implements Ledger {
  private final LedgerStore store;

  public RecordLedger(LedgerStore store) {
    this.store = store;
  }

  public Object save(UUID owner, UUID id, Entry entry) {
    if (id == null && entry.clientRequestId() != null) {
      Optional<UUID> previous = store.lockRequest(owner, entry.clientRequestId());
      if (previous.isPresent()) return store.get(owner, previous.get());
    }
    LedgerStore.Posted original = id == null ? null : store.lockPosted(owner, id);
    store.validateReferences(owner, entry, original == null ? null : original.categoryId(), original);
    return store.get(owner, store.write(owner, id, entry));
  }

  public void validate(UUID owner, Entry entry, UUID retainedCategory) {
    store.validateReferences(owner, entry, retainedCategory, null);
  }

  @Transactional(readOnly = true)
  public Object get(UUID owner, UUID id) {
    return store.get(owner, id);
  }

  @Transactional(readOnly = true)
  public Object list(
      UUID owner,
      LocalDate from,
      LocalDate to,
      UUID wallet,
      UUID category,
      String search,
      String type,
      UUID tag) {
    if (from != null && to != null && from.isAfter(to))
      throw new IllegalArgumentException("Invalid period");
    return store.list(owner, from, to, wallet, category, search, type, tag);
  }

  public void delete(UUID owner, UUID id) {
    store.delete(owner, id);
  }
}
