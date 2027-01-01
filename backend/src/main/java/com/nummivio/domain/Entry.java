package com.nummivio.domain;

import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

public record Entry(
    String type,
    Long amount,
    UUID walletId,
    UUID toWalletId,
    UUID categoryId,
    LocalDate date,
    String note,
    List<UUID> tagIds,
    UUID clientRequestId) {
  public static final long MAX = 9_000_000_000_000_000L;

  public Entry {
    if (type == null
        || !Set.of("INCOME", "EXPENSE", "TRANSFER", "ADJUSTMENT").contains(type)
        || amount == null
        || amount == 0
        || amount < -MAX
        || amount > MAX
        || (!"ADJUSTMENT".equals(type) && amount < 0)
        || walletId == null
        || date == null
        || ("TRANSFER".equals(type) != (toWalletId != null))
        || walletId.equals(toWalletId)
        || ((type.equals("INCOME") || type.equals("EXPENSE")) != (categoryId != null))
        || note != null && note.length() > 2000)
      throw new IllegalArgumentException("Invalid transaction");
    tagIds = tagIds == null ? List.of() : List.copyOf(tagIds);
    if (tagIds.size() > 50 || new HashSet<>(tagIds).size() != tagIds.size())
      throw new IllegalArgumentException("Invalid tags");
  }
}
