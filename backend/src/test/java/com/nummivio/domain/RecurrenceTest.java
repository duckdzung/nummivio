package com.nummivio.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class RecurrenceTest {
  @Test
  void restoresMonthlyAnchorAfterFebruary() {
    var feb = Recurrence.advance(LocalDate.parse("2028-01-31"), Recurrence.Frequency.MONTHLY, 31);
    assertEquals(LocalDate.parse("2028-02-29"), feb);
    assertEquals(
        LocalDate.parse("2028-03-31"), Recurrence.advance(feb, Recurrence.Frequency.MONTHLY, 31));
  }

  @Test
  void occurrenceIsStableAndPerRule() {
    UUID r = UUID.randomUUID();
    LocalDate d = LocalDate.parse("2028-01-01");
    assertEquals(Recurrence.occurrence(r, d), Recurrence.occurrence(r, d));
    assertNotEquals(Recurrence.occurrence(r, d), Recurrence.occurrence(r, d.plusWeeks(1)));
    assertNotEquals(Recurrence.occurrence(r, d), Recurrence.occurrence(UUID.randomUUID(), d));
  }
}
