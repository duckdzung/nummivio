package com.nummivio.application;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public interface Catalog {
  record Wallet(
      String name,
      String type,
      Long openingBalance,
      String icon,
      Boolean archived,
      String bankName,
      Integer rateBps,
      Integer termMonths,
      LocalDate startDate,
      LocalDate maturityDate) {
    public boolean hasSavings() {
      return bankName != null
          || rateBps != null
          || termMonths != null
          || startDate != null
          || maturityDate != null;
    }
  }

  record Category(
      String name,
      String type,
      String icon,
      UUID parentId,
      Boolean archived,
      boolean parentSpecified) {}

  record Tag(String name) {}

  record WalletView(
      UUID id,
      String name,
      String type,
      String icon,
      boolean archived,
      long openingBalance,
      BigDecimal balance,
      String bankName,
      Integer rateBps,
      Integer termMonths,
      LocalDate startDate,
      LocalDate maturityDate,
      Long principal,
      LocalDate closedDate,
      Long actualInterest) {}

  record CategoryView(
      UUID id, String name, String type, String icon, UUID parentId, boolean archived) {}

  record TagView(UUID id, String name) {}

  List<WalletView> wallets(UUID user);

  WalletView saveWallet(UUID user, UUID id, Wallet wallet);

  List<CategoryView> categories(UUID user);

  CategoryView saveCategory(UUID user, UUID id, Category category);

  List<TagView> tags(UUID user);

  TagView saveTag(UUID user, Tag tag);

  void deleteTag(UUID user, UUID id);
}
