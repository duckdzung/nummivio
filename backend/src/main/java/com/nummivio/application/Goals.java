package com.nummivio.application;

import com.nummivio.application.port.GoalStore;
import com.nummivio.domain.Entry;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class Goals {
  public record Goal(
      UUID id,
      String name,
      long targetAmount,
      LocalDate targetDate,
      String icon,
      BigDecimal savedAmount) {}

  public record Contribution(UUID id, long amount, LocalDate date) {}

  /** Only omitted fields inherit the stored value on PATCH. */
  public record Change(String name, Long targetAmount, LocalDate targetDate, String icon) {
    GoalDetails applyTo(Goal current) {
      return new GoalDetails(
          name == null ? current.name() : name,
          targetAmount == null ? current.targetAmount() : targetAmount,
          targetDate == null ? current.targetDate() : targetDate,
          icon == null ? current.icon() : icon);
    }
  }

  public record GoalDetails(String name, long targetAmount, LocalDate targetDate, String icon) {
    public GoalDetails {
      if (name == null
          || targetAmount <= 0
          || targetAmount > Entry.MAX
          || targetDate == null
          || icon == null) throw new IllegalArgumentException("Incomplete goal");
      name = name.strip();
      if (name.isBlank() || name.length() > 128 || icon.length() > 64)
        throw new IllegalArgumentException("Invalid goal");
    }
  }

  private final GoalStore store;

  public Goals(GoalStore store) {
    this.store = store;
  }

  @Transactional(readOnly = true)
  public List<Goal> list(UUID owner) {
    return store.list(owner);
  }

  public Goal create(UUID owner, GoalDetails details) {
    var goalId = UUID.randomUUID();
    store.insert(owner, goalId, details);
    return requireGoal(owner, goalId);
  }

  public Goal update(UUID owner, UUID goalId, Change change) {
    var current = requireGoal(owner, goalId);
    store.update(owner, goalId, change.applyTo(current));
    return requireGoal(owner, goalId);
  }

  public void delete(UUID owner, UUID goalId) {
    if (!store.delete(owner, goalId)) throw new RecordNotFound();
  }

  @Transactional(readOnly = true)
  public List<Contribution> contributions(UUID owner, UUID goalId) {
    requireGoal(owner, goalId);
    return store.contributions(owner, goalId);
  }

  public Goal addContribution(UUID owner, UUID goalId, long amount, LocalDate date) {
    requireGoal(owner, goalId);
    store.addContribution(owner, goalId, amount, date);
    return requireGoal(owner, goalId);
  }

  public void deleteContribution(UUID owner, UUID goalId, UUID contributionId) {
    requireGoal(owner, goalId);
    if (!store.deleteContribution(owner, goalId, contributionId)) throw new RecordNotFound();
  }

  private Goal requireGoal(UUID owner, UUID goalId) {
    return store.find(owner, goalId).orElseThrow(RecordNotFound::new);
  }
}
