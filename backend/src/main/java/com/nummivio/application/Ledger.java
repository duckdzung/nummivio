package com.nummivio.application;

import com.nummivio.domain.Entry;
import java.time.LocalDate;
import java.util.Date;
import java.util.List;
import java.util.UUID;

public interface Ledger {
  record Posting(
      UUID id,
      String type,
      long amount,
      UUID walletId,
      UUID toWalletId,
      UUID categoryId,
      LocalDate date,
      String note,
      Date createdAt,
      List<UUID> tagIds) {}

  record Filters(
      LocalDate from,
      LocalDate to,
      UUID walletId,
      UUID categoryId,
      String search,
      String type,
      UUID tagId) {
    public Filters {
      if (from != null && to != null && from.isAfter(to))
        throw new IllegalArgumentException("Invalid period");
      if (search != null && search.length() > 200)
        throw new IllegalArgumentException("Invalid search");
    }
  }

  /** Only an existing, owner-scoped posting can supply a retained category. */
  void validate(UUID owner, Entry entry, UUID retainedCategory);

  Posting create(UUID owner, Entry entry);

  Posting update(UUID owner, UUID id, Entry entry);

  Posting get(UUID owner, UUID id);

  List<Posting> list(UUID owner, Filters filters);

  void delete(UUID owner, UUID id);
}
