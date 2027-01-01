package com.nummivio.infrastructure;

import com.nummivio.application.RecurringRules;
import com.nummivio.application.port.RecurringStore;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
public class RecurringScheduler {
  private final RecurringStore store;
  private final RecurringRules rules;

  public RecurringScheduler(RecurringStore store, RecurringRules rules) {
    this.store = store;
    this.rules = rules;
  }

  @Scheduled(fixedDelayString = "${nummivio.recurring.interval:60000}")
  public void tick() {
    for (var candidate : store.dueCandidates()) {
      try {
        rules.postIfDue(candidate);
      } catch (ResponseStatusException ex) {
        if (!ex.getStatusCode().is4xxClientError()) throw ex;
        // Posting rolled back. The owner might have fixed the rule in the meantime.
        store.pauseIfUnchanged(candidate);
      }
    }
  }
}
