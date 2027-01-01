package com.nummivio.domain;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.NavigableMap;
import java.util.NavigableSet;
import java.util.Optional;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.UUID;

/**
 * A recurring spending limit is an effective-dated definition, not a transaction or a monthly job.
 * Exact-month exceptions take precedence.
 */
public final class BudgetTimeline {
  public record Term(
      UUID id,
      LocalDate month,
      boolean onlyMonth,
      boolean active,
      long limit,
      BudgetIdentity identity,
      BudgetScope scope) {
    public Term {
      if (id == null
          || month == null
          || month.getDayOfMonth() != 1
          || month.getYear() < 1900
          || month.getYear() > 9999
          || limit <= 0
          || limit > Entry.MAX
          || identity == null
          || identity.name() == null
          || identity.icon() == null
          || scope == null) throw new IllegalArgumentException("Invalid budget term");
    }
  }

  public record Allocation(UUID category, LocalDate from, LocalDate until) {
    public Allocation {
      if (category == null
          || from == null
          || from.getDayOfMonth() != 1
          || until != null && (until.getDayOfMonth() != 1 || !from.isBefore(until)))
        throw new IllegalArgumentException("Invalid budget allocation");
    }
  }

  private final NavigableMap<LocalDate, Term> base = new TreeMap<>();
  private final NavigableMap<LocalDate, Term> exceptions = new TreeMap<>();

  public BudgetTimeline(Collection<Term> terms) {
    for (Term term : terms) {
      Map<LocalDate, Term> target = term.onlyMonth() ? exceptions : base;
      if (target.put(term.month(), term) != null)
        throw new IllegalArgumentException("Duplicate effective budget term");
    }
    if (base.isEmpty() && exceptions.isEmpty())
      throw new IllegalArgumentException("Empty budget timeline");
    // Older backups can consist entirely of single-month exceptions.
    if (!base.isEmpty() && !exceptions.isEmpty() && exceptions.firstKey().isBefore(base.firstKey()))
      throw new IllegalArgumentException("Exception before first budget term");
  }

  public Optional<Term> effective(LocalDate month) {
    Term override = exceptions.get(month);
    if (override != null) return Optional.of(override);
    var regular = base.floorEntry(month);
    return regular == null ? Optional.empty() : Optional.of(regular.getValue());
  }

  /** Every category interval is finite or open-ended; no expansion over future months. */
  public List<Allocation> allocations() {
    NavigableSet<LocalDate> boundaries = new TreeSet<>(base.keySet());
    for (var month : exceptions.keySet()) {
      boundaries.add(month);
      boundaries.add(month.plusMonths(1));
    }
    List<Allocation> result = new ArrayList<>();
    for (var month : boundaries) {
      LocalDate until = boundaries.higher(month);
      Optional<Term> active = effective(month).filter(Term::active);
      if (active.isEmpty()) continue;
      for (var category : active.get().scope().categoryIds()) {
        result.add(new Allocation(category, month, until));
      }
    }
    return result;
  }

  /**
   * Same exact-category conflict rule as legacy monthly budgets, but for intervals. Parent/child
   * overlap remains allowed between independent scopes and is surfaced by the overview. Adjacent
   * intervals are not conflicts.
   */
  public static void validateNoConflicts(Collection<Allocation> allocations) {
    Map<UUID, List<Allocation>> byCategory = new HashMap<>();
    for (var allocation : allocations)
      byCategory.computeIfAbsent(allocation.category(), k -> new ArrayList<>()).add(allocation);
    for (var group : byCategory.values()) {
      group.sort(Comparator.comparing(Allocation::from));
      Allocation previous = null;
      for (var next : group) {
        if (previous != null
            && (previous.until() == null || next.from().isBefore(previous.until())))
          throw new IllegalArgumentException("Conflicting budget category and period");
        previous = next;
      }
    }
  }
}
