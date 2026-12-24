package com.nummivio.application;

import com.nummivio.domain.Entry;
import java.time.LocalDate;
import java.util.*;

public interface Ledger {
  /** A retained category can only come from an existing, owner-scoped record, never from HTTP input. */
  void validate(UUID owner, Entry entry, UUID retainedCategory);

  Object save(UUID owner, UUID id, Entry entry);

  Object get(UUID owner, UUID id);

  Object list(
      UUID owner,
      LocalDate from,
      LocalDate to,
      UUID wallet,
      UUID category,
      String search,
      String type,
      UUID tag);

  void delete(UUID owner, UUID id);
}
