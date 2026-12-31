package com.nummivio.domain;

import java.time.LocalDate;
import java.util.*;

/** A recurring spending limit is an effective-dated definition, not a
 * transaction or a monthly job. Exact-month exceptions take precedence. */
public final class BudgetTimeline {
  public record Term(UUID id, LocalDate month, boolean onlyMonth, boolean active,
                     long limit, BudgetIdentity identity, BudgetScope scope) {
    public Term {
      if(id==null || month==null || month.getDayOfMonth()!=1 || month.getYear()<1900 || month.getYear()>9999 || limit<=0 || limit>Entry.MAX
          || identity==null || identity.name()==null || identity.icon()==null || scope==null)
        throw new IllegalArgumentException("Invalid budget term");
    }
  }
  public record Allocation(UUID category, LocalDate from, LocalDate until) {
    public Allocation {
      if(category==null||from==null||from.getDayOfMonth()!=1||
          until!=null&&(until.getDayOfMonth()!=1||!from.isBefore(until)))
        throw new IllegalArgumentException("Invalid budget allocation");
    }
  }

  private final NavigableMap<LocalDate,Term> base=new TreeMap<>(),exceptions=new TreeMap<>();
  public BudgetTimeline(Collection<Term> terms) {
    for(Term term:terms) {
      if((term.onlyMonth()?exceptions:base).put(term.month(),term)!=null)
        throw new IllegalArgumentException("Duplicate effective budget term");
    }
    // A plan restored from a legacy one-month budget owns only exact-month terms.
    if(base.isEmpty()&&exceptions.isEmpty() || !base.isEmpty()&&!exceptions.isEmpty()&&exceptions.firstKey().isBefore(base.firstKey()))
      throw new IllegalArgumentException("Invalid budget timeline");
  }

  public Optional<Term> effective(LocalDate month) {
    Term override=exceptions.get(month);
    if(override!=null)return Optional.of(override);
    var regular=base.floorEntry(month);
    return regular==null?Optional.empty():Optional.of(regular.getValue());
  }

  /** Every category interval is finite or open-ended; no expansion over future months. */
  public List<Allocation> allocations() {
    var boundaries=new TreeSet<LocalDate>(base.keySet());
    for(var month:exceptions.keySet()){boundaries.add(month);boundaries.add(month.plusMonths(1));}
    var result=new ArrayList<Allocation>();
    for(var month:boundaries) {
      LocalDate until=boundaries.higher(month);
      var term=effective(month);
      if(term.isPresent()&&term.get().active())
        for(var category:term.get().scope().categoryIds())result.add(new Allocation(category,month,until));
    }
    return result;
  }

  /** Same exact-category conflict rule as legacy monthly budgets, but for intervals.
   * Parent/child overlap remains allowed between independent scopes and is
   * surfaced by the overview. Adjacent intervals are not conflicts. */
  public static void validateNoConflicts(Collection<Allocation> allocations) {
    var byCategory=new HashMap<UUID,List<Allocation>>();
    for(var allocation:allocations)byCategory.computeIfAbsent(allocation.category(),k->new ArrayList<>()).add(allocation);
    for(var group:byCategory.values()){
      group.sort(Comparator.comparing(Allocation::from));
      Allocation previous=null;
      for(var next:group){
        if(previous!=null&&(previous.until()==null||next.from().isBefore(previous.until())))
          throw new IllegalArgumentException("Conflicting budget category and period");
        previous=next;
      }
    }
  }
}
