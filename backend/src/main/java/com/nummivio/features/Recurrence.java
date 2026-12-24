package com.nummivio.features;

import java.time.LocalDate;
import java.util.UUID;
import java.nio.charset.StandardCharsets;

final class Recurrence {
 enum Frequency { WEEKLY, MONTHLY, YEARLY }
 static LocalDate advance(LocalDate current, Frequency frequency,int anchorDay) {
  return switch(frequency) {
   case WEEKLY -> current.plusWeeks(1);
   case MONTHLY, YEARLY -> {
    LocalDate next=frequency==Frequency.MONTHLY? current.plusMonths(1):current.plusYears(1);
    yield next.withDayOfMonth(Math.min(anchorDay,next.lengthOfMonth()));
   }
  };
 }
 static UUID occurrence(UUID rule,LocalDate date){return UUID.nameUUIDFromBytes((rule+":"+date).getBytes(StandardCharsets.UTF_8));}
}
