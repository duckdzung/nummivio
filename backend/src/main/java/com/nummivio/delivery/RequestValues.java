package com.nummivio.delivery;

import com.nummivio.domain.Entry;
import java.security.Principal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

final class RequestValues {
  private RequestValues() {}

  static UUID ownerId(Principal principal) {
    return UUID.fromString(principal.getName());
  }

  static long positiveAmount(Object value) {
    try {
      long amount = Long.parseLong(String.valueOf(value));
      if (amount <= 0 || amount > Entry.MAX) throw new IllegalArgumentException("Invalid input");
      return amount;
    } catch (NumberFormatException ex) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid amount", ex);
    }
  }

  static LocalDate date(Object value) {
    try {
      return LocalDate.parse(String.valueOf(value));
    } catch (DateTimeParseException ex) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid date", ex);
    }
  }

  static LocalDate month(String value) {
    try {
      return YearMonth.parse(value).atDay(1);
    } catch (DateTimeParseException ex) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid month", ex);
    }
  }
}
