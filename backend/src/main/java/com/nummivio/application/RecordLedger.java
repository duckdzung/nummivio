package com.nummivio.application;

import com.nummivio.application.port.LedgerStore;
import com.nummivio.domain.Entry;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** A posting and its tag links share a transaction, including both sides of a transfer. */
@Service
@Transactional
public class RecordLedger implements Ledger {
  private final LedgerStore store;

  public RecordLedger(LedgerStore store) {
    this.store = store;
  }

  @Override
  public Posting create(UUID owner, Entry entry) {
    // Return the original result even if its wallet was archived after the first request.
    if (entry.clientRequestId() != null) {
      Optional<UUID> previous = store.lockRequest(owner, entry.clientRequestId());
      if (previous.isPresent()) return store.get(owner, previous.get());
    }
    store.validateReferences(owner, entry, null, null);
    var id = store.insert(owner, entry);
    return store.get(owner, id);
  }

  @Override
  public Posting update(UUID owner, UUID id, Entry entry) {
    var original = store.lockPosted(owner, id);
    store.validateReferences(owner, entry, original.categoryId(), original);
    store.update(owner, id, entry);
    return store.get(owner, id);
  }

  @Override
  public List<Posting> move(UUID owner, UUID id, Move move) {
    if (id.equals(move.anchorId()))
      throw new IllegalArgumentException("Select a different transaction as anchor");
    return store.move(owner, id, move);
  }

  @Override
  public void validate(UUID owner, Entry entry, UUID retainedCategory) {
    store.validateReferences(owner, entry, retainedCategory, null);
  }

  @Override
  @Transactional(readOnly = true)
  public Posting get(UUID owner, UUID id) {
    return store.get(owner, id);
  }

  @Override
  @Transactional(readOnly = true)
  public List<Posting> list(UUID owner, Filters filters) {
    return store.list(owner, filters);
  }

  @Override
  public void delete(UUID owner, UUID id) {
    store.delete(owner, id);
  }
}
