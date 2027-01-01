package com.nummivio.application;

import com.nummivio.application.port.RecurringStore;
import com.nummivio.application.port.RecurringStore.Candidate;
import com.nummivio.application.port.RecurringStore.DueRule;
import com.nummivio.domain.Entry;
import com.nummivio.domain.Recurrence;
import com.nummivio.domain.Recurrence.Frequency;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class RecurringRules {
  public record Rule(
      UUID id, Entry transaction, Frequency frequency, LocalDate nextDate, boolean active) {
    public Rule {
      if (id == null || transaction == null || frequency == null || nextDate == null)
        throw new IllegalArgumentException("Incomplete recurring rule");
    }

    Entry occurrence() {
      return new Entry(
          transaction.type(),
          transaction.amount(),
          transaction.walletId(),
          transaction.toWalletId(),
          transaction.categoryId(),
          nextDate,
          transaction.note(),
          transaction.tagIds(),
          Recurrence.occurrence(id, nextDate));
    }
  }

  public record Change(Entry transaction, Frequency frequency, LocalDate nextDate, Boolean active) {
    Rule applyTo(Rule rule) {
      return new Rule(
          rule.id(),
          transaction == null ? rule.transaction() : transaction,
          frequency == null ? rule.frequency() : frequency,
          nextDate == null ? rule.nextDate() : nextDate,
          active == null ? rule.active() : active);
    }
  }

  private final RecurringStore store;
  private final Ledger ledger;

  public RecurringRules(RecurringStore store, Ledger ledger) {
    this.store = store;
    this.ledger = ledger;
  }

  @Transactional(readOnly = true)
  public List<Rule> list(UUID owner) {
    return store.list(owner);
  }

  public Rule create(UUID owner, Change change) {
    var rule =
        new Rule(
            UUID.randomUUID(),
            change.transaction(),
            change.frequency(),
            change.nextDate(),
            change.active() == null || change.active());
    store.lockCatalog(owner);
    ledger.validate(owner, rule.transaction(), null);
    store.insert(owner, rule);
    return rule;
  }

  public Rule update(UUID owner, UUID id, Change change) {
    store.lockCatalog(owner);
    var current = store.lockRule(owner, id).orElseThrow(RecordNotFound::new);
    var revised = change.applyTo(current);
    // A pause must still succeed when a reference in the original template was archived.
    if (revised.active() || change.transaction() != null) {
      UUID retained = revised.active() ? null : current.transaction().categoryId();
      ledger.validate(owner, revised.transaction(), retained);
    }
    store.update(owner, revised);
    return revised;
  }

  public void delete(UUID owner, UUID id) {
    if (!store.delete(owner, id)) throw new RecordNotFound();
  }

  /** Post and advance together, or roll back both for this candidate. */
  public void postIfDue(Candidate candidate) {
    store.lockCatalog(candidate.owner());
    Optional<DueRule> due = store.lockIfDue(candidate);
    if (due.isEmpty()) return;
    var rule = due.get().rule();
    ledger.create(candidate.owner(), rule.occurrence());
    var nextDate = Recurrence.advance(rule.nextDate(), rule.frequency(), due.get().anchorDay());
    store.advance(candidate, nextDate);
  }
}
