package com.nummivio.application;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public interface Reports {
  record CategoryTotal(UUID categoryId, BigDecimal amount) {}

  record DayTotal(LocalDate date, BigDecimal income, BigDecimal expense) {}

  record WalletTotal(UUID walletId, BigDecimal balance, BigDecimal income, BigDecimal expense) {}

  record Summary(
      BigDecimal income,
      BigDecimal expense,
      BigDecimal net,
      List<CategoryTotal> byIncomeCategory,
      List<CategoryTotal> byCategory,
      List<CategoryTotal> byParentCategory,
      List<DayTotal> byDay,
      List<WalletTotal> byWallet,
      BigDecimal balance) {}

  Summary summary(UUID owner, LocalDate from, LocalDate to);
}
