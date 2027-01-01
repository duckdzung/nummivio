package com.nummivio.application;

import com.nummivio.application.port.BudgetPlanStore;
import com.nummivio.domain.BudgetIdentity;
import com.nummivio.domain.BudgetScope;
import com.nummivio.domain.BudgetTimeline;
import com.nummivio.domain.BudgetTimeline.Term;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class BudgetPlans {
  public record MonthlyPlan(
      UUID id,
      UUID planId,
      String kind,
      String name,
      String icon,
      String month,
      long limit,
      List<UUID> categoryIds,
      BigDecimal spent,
      BigDecimal planned,
      BigDecimal remaining,
      UUID categoryId) {}

  public enum Apply {
    MONTH,
    FUTURE
  }

  public record Change(Apply apply, Long limit, String name, String icon, BudgetScope scope) {
    Term revise(LocalDate month, Term current) {
      var identity =
          new BudgetIdentity(
              name == null ? current.identity().name() : name,
              icon == null ? current.identity().icon() : icon);
      return new Term(
          UUID.randomUUID(),
          month,
          apply == Apply.MONTH,
          true,
          limit == null ? current.limit() : limit,
          identity,
          scope == null ? current.scope() : scope);
    }
  }

  public static final class Conflict extends RuntimeException {
    Conflict(IllegalArgumentException cause) {
      super("Conflicting or invalid record", cause);
    }
  }

  private final BudgetPlanStore store;

  public BudgetPlans(BudgetPlanStore store) {
    this.store = store;
  }

  @Transactional(readOnly = true)
  public List<MonthlyPlan> list(UUID owner, LocalDate month) {
    return store.list(owner, month);
  }

  public MonthlyPlan create(
      UUID owner, LocalDate month, long limit, BudgetIdentity identity, BudgetScope scope) {
    store.lockOwner(owner);
    scope.validate(store.categories(owner), List.of());
    var initial = new Term(UUID.randomUUID(), month, false, true, limit, identity, scope);
    var planId = UUID.randomUUID();
    store.insertPlan(owner, planId);
    return saveAndCheck(owner, planId, initial);
  }

  public MonthlyPlan update(UUID owner, UUID planId, LocalDate month, Change change) {
    store.lockOwner(owner);
    var current = currentTerm(owner, planId, month);
    if (change.apply() == null) throw new IllegalArgumentException("Missing apply mode");
    var revision = change.revise(month, current);
    revision.scope().validate(store.categories(owner), current.scope().categoryIds());
    // Keep independently scheduled later changes when replacing this month's exception.
    if (change.apply() == Apply.FUTURE) store.deleteException(owner, planId, month);
    return saveAndCheck(owner, planId, revision);
  }

  public void stop(UUID owner, UUID planId, LocalDate month, Apply apply) {
    store.lockOwner(owner);
    var current = currentTerm(owner, planId, month);
    if (apply == null) throw new IllegalArgumentException("Missing apply mode");
    // Unlike an edit, a permanent stop cancels subsequent terms as well.
    if (apply == Apply.FUTURE) store.deleteFutureTerms(owner, planId, month);
    store.saveTerm(
        owner,
        planId,
        new Term(
            UUID.randomUUID(),
            month,
            apply == Apply.MONTH,
            false,
            current.limit(),
            current.identity(),
            current.scope()));
  }

  private Term currentTerm(UUID owner, UUID planId, LocalDate month) {
    List<Term> terms = store.termsByPlan(owner).get(planId);
    if (terms == null) throw new RecordNotFound();
    return new BudgetTimeline(terms)
        .effective(month)
        .filter(Term::active)
        .orElseThrow(RecordNotFound::new);
  }

  // Check all plans under the owner's lock. A conflict rolls back the entire change.
  private MonthlyPlan saveAndCheck(UUID owner, UUID planId, Term term) {
    store.saveTerm(owner, planId, term);
    List<BudgetTimeline.Allocation> allocations = new ArrayList<>();
    for (List<Term> terms : store.termsByPlan(owner).values()) {
      allocations.addAll(new BudgetTimeline(terms).allocations());
    }
    try {
      BudgetTimeline.validateNoConflicts(allocations);
    } catch (IllegalArgumentException ex) {
      throw new Conflict(ex);
    }
    return store.find(owner, planId, term.month()).orElseThrow(RecordNotFound::new);
  }
}
