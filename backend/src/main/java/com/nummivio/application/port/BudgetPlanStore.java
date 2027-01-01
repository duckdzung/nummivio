package com.nummivio.application.port;

import com.nummivio.application.BudgetPlans.MonthlyPlan;
import com.nummivio.domain.BudgetTimeline.Term;
import com.nummivio.domain.CategoryTree;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

public interface BudgetPlanStore {
  List<MonthlyPlan> list(UUID owner, LocalDate month);

  Optional<MonthlyPlan> find(UUID owner, UUID planId, LocalDate month);

  void lockOwner(UUID owner);

  CategoryTree categories(UUID owner);

  Map<UUID, List<Term>> termsByPlan(UUID owner);

  void insertPlan(UUID owner, UUID planId);

  void saveTerm(UUID owner, UUID planId, Term term);

  void deleteException(UUID owner, UUID planId, LocalDate month);

  void deleteFutureTerms(UUID owner, UUID planId, LocalDate month);
}
