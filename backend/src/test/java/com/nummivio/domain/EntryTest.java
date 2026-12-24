package com.nummivio.domain;

import static org.junit.jupiter.api.Assertions.*;

import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;

class EntryTest {
  final UUID w = UUID.randomUUID(), c = UUID.randomUUID();

  Entry entry(String type, long money, UUID to, UUID cat) {
    return new Entry(type, money, w, to, cat, LocalDate.of(2026, 12, 25), null, null, null);
  }

  @Test
  void expenseRequiresPositiveAmountAndCategory() {
    assertThrows(IllegalArgumentException.class, () -> entry("EXPENSE", -1, null, c));
    assertThrows(IllegalArgumentException.class, () -> entry("EXPENSE", 1, null, null));
    assertEquals(1, entry("EXPENSE", 1, null, c).amount());
  }

  @Test
  void transferRequiresDistinctWalletsAndNoCategory() {
    assertThrows(IllegalArgumentException.class, () -> entry("TRANSFER", 2, w, null));
    assertThrows(IllegalArgumentException.class, () -> entry("TRANSFER", 2, c, c));
    assertDoesNotThrow(() -> entry("TRANSFER", 2, c, null));
  }

  @Test
  void adjustmentCanBeSignedButNotZeroOrOutsideSafeRange() {
    assertDoesNotThrow(() -> entry("ADJUSTMENT", -2, null, null));
    assertThrows(IllegalArgumentException.class, () -> entry("ADJUSTMENT", 0, null, null));
    assertThrows(
        IllegalArgumentException.class, () -> entry("ADJUSTMENT", Long.MIN_VALUE, null, null));
  }
}
