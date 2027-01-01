package com.nummivio.domain;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.UUID;

public final class Recurrence {
  private Recurrence() {}

  public enum Frequency {
    WEEKLY,
    MONTHLY,
    YEARLY
  }

  public static LocalDate advance(LocalDate current, Frequency frequency, int anchorDay) {
    return switch (frequency) {
      case WEEKLY -> current.plusWeeks(1);
      case MONTHLY -> anchored(current.plusMonths(1), anchorDay);
      case YEARLY -> anchored(current.plusYears(1), anchorDay);
    };
  }

  private static LocalDate anchored(LocalDate next, int anchorDay) {
    return next.withDayOfMonth(Math.min(anchorDay, next.lengthOfMonth()));
  }

  public static UUID occurrence(UUID rule, LocalDate date) {
    return UUID.nameUUIDFromBytes((rule + ":" + date).getBytes(StandardCharsets.UTF_8));
  }
}
