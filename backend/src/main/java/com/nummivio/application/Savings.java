package com.nummivio.application;

import com.nummivio.application.Catalog.WalletView;
import com.nummivio.domain.Entry;
import java.time.LocalDate;
import java.util.UUID;

public interface Savings {
  record Open(UUID clientRequestId, String name, String bankName, Long principal,
              Integer rateBps, Integer termMonths, LocalDate startDate,
              Boolean existing, UUID sourceWalletId) {
    public Open {
      if (clientRequestId == null || existing == null || existing != (sourceWalletId == null)
          || name == null || name.isBlank() || name.length() > 100
          || bankName == null || bankName.isBlank() || bankName.length() > 100
          || startDate == null || startDate.getYear() < 1000 || startDate.getYear() > 9989
          || principal == null || principal <= 0 || principal > Entry.MAX
          || rateBps == null || rateBps < 0 || rateBps > 2000
          || termMonths == null || termMonths < 1 || termMonths > 120)
        throw new IllegalArgumentException("Invalid deposit");
      name = name.strip();
      bankName = bankName.strip();
    }
  }

  enum Action { SETTLE, RENEW_PRINCIPAL, RENEW_ALL }

  record Close(UUID clientRequestId, Action action, LocalDate date, Long actualInterest,
               UUID destinationWalletId, Integer rateBps, Integer termMonths) {
    public Close {
      if (clientRequestId == null || action == null || date == null
          || actualInterest == null || actualInterest < 0 || actualInterest > Entry.MAX
          || (action == Action.RENEW_ALL) != (destinationWalletId == null)
          || action == Action.SETTLE && (rateBps != null || termMonths != null))
        throw new IllegalArgumentException("Invalid settlement");
    }
  }

  WalletView open(UUID owner, Open command);
  WalletView close(UUID owner, UUID id, Close command);
}
