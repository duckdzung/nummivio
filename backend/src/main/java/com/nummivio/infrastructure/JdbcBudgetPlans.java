package com.nummivio.infrastructure;

import com.nummivio.application.BudgetPlans.MonthlyPlan;
import com.nummivio.application.port.BudgetPlanStore;
import com.nummivio.domain.BudgetIdentity;
import com.nummivio.domain.BudgetScope;
import com.nummivio.domain.BudgetTimeline.Term;
import com.nummivio.domain.CategoryTree;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

@Repository
class JdbcBudgetPlans implements BudgetPlanStore {
  private static final String MONTHLY_PLANS =
      """
      with period as (select ?::date as month)
      select p.id,'MONTHLY' as "kind",t.name,t.icon,to_char(r.month,'YYYY-MM') as month,
             t.amount as "limit",scope.ids as "categoryIds",s.spent,s.planned,t.amount-s.spent as remaining
      from budget_plans p cross join period r
      cross join lateral (
        select term.* from budget_plan_terms term where term.plan_id=p.id and term.user_id=p.user_id
          and term.month<=r.month and (not term.only_month or term.month=r.month)
        order by term.only_month desc,term.month desc limit 1
      ) t
      cross join lateral (
        select string_agg(bc.category_id::text,',' order by bc.category_id) ids
          from budget_plan_categories bc where bc.term_id=t.id and bc.user_id=p.user_id
      ) scope
      cross join lateral (
        with recursive family(id) as (
          select bc.category_id from budget_plan_categories bc where bc.term_id=t.id and bc.user_id=p.user_id
          union select c.id from categories c join family f on c.parent_id=f.id where c.user_id=p.user_id
        )
        select coalesce(sum(tx.amount),0) spent,
               coalesce(sum(tx.amount) filter(where tx.date > (now() at time zone coalesce((select timezone from users where id=p.user_id),'Asia/Ho_Chi_Minh'))::date),0) planned
        from family f join transactions tx on tx.category_id=f.id
        where tx.user_id=p.user_id and tx.type='EXPENSE' and tx.date>=r.month and tx.date<r.month+interval '1 month'
      ) s where p.user_id=? and t.active
      """;
  private static final String TERMS =
      """
      select t.id,t.plan_id,t.month,t.only_month,t.active,t.amount,t.name,t.icon,
        (select string_agg(c.category_id::text,',' order by c.category_id)
         from budget_plan_categories c where c.term_id=t.id and c.user_id=t.user_id) ids
      from budget_plan_terms t where t.user_id=?
      """;

  private static final RowMapper<MonthlyPlan> MONTHLY_PLAN =
      (row, index) -> {
        var id = row.getObject("id", UUID.class);
        var scope = categoryScope(row.getString("categoryIds"));
        return new MonthlyPlan(
            id,
            id,
            row.getString("kind"),
            row.getString("name"),
            row.getString("icon"),
            row.getString("month"),
            row.getLong("limit"),
            scope.categoryIds(),
            row.getBigDecimal("spent"),
            row.getBigDecimal("planned"),
            row.getBigDecimal("remaining"),
            scope.legacyId());
      };

  private final JdbcTemplate db;
  private final Quotas quotas;

  JdbcBudgetPlans(JdbcTemplate db, Quotas quotas) {
    this.db = db;
    this.quotas = quotas;
  }

  private static BudgetScope categoryScope(String ids) {
    return new BudgetScope(Arrays.stream(ids.split(",")).map(UUID::fromString).toList());
  }

  @Override
  public List<MonthlyPlan> list(UUID owner, LocalDate month) {
    return db.query(MONTHLY_PLANS + " order by p.id", MONTHLY_PLAN, month, owner);
  }

  @Override
  public Optional<MonthlyPlan> find(UUID owner, UUID planId, LocalDate month) {
    return db.query(MONTHLY_PLANS + " and p.id=?", MONTHLY_PLAN, month, owner, planId).stream()
        .findFirst();
  }

  @Override
  public void lockOwner(UUID owner) {
    JdbcCategoryTree.lockForChange(db, owner);
  }

  @Override
  public CategoryTree categories(UUID owner) {
    return JdbcCategoryTree.load(db, owner, null);
  }

  @Override
  public Map<UUID, List<Term>> termsByPlan(UUID owner) {
    Map<UUID, List<Term>> plans = new HashMap<>();
    db.query(
        TERMS,
        row -> {
          var term =
              new Term(
                  row.getObject("id", UUID.class),
                  row.getObject("month", LocalDate.class),
                  row.getBoolean("only_month"),
                  row.getBoolean("active"),
                  row.getLong("amount"),
                  new BudgetIdentity(row.getString("name"), row.getString("icon")),
                  categoryScope(row.getString("ids")));
          var planId = row.getObject("plan_id", UUID.class);
          plans.computeIfAbsent(planId, ignored -> new ArrayList<>()).add(term);
        },
        owner);
    return plans;
  }

  @Override
  public void insertPlan(UUID owner, UUID planId) {
    quotas.requireRoom(owner, Quotas.Kind.BUDGET_PLANS);
    db.update("insert into budget_plans(id,user_id) values(?,?)", planId, owner);
  }

  @Override
  public void saveTerm(UUID owner, UUID planId, Term term) {
    List<UUID> existing =
        db.queryForList(
            """
            select id from budget_plan_terms where user_id=? and plan_id=? and month=? and only_month=?
            """,
            UUID.class,
            owner,
            planId,
            term.month(),
            term.onlyMonth());
    UUID termId = existing.isEmpty() ? term.id() : existing.getFirst();
    if (existing.isEmpty()) {
      quotas.requireRoom(owner, Quotas.Kind.BUDGET_PLAN_TERMS);
      db.update(
          """
          insert into budget_plan_terms(id,user_id,plan_id,month,only_month,active,amount,name,icon)
          values(?,?,?,?,?,?,?,?,?)
          """,
          termId,
          owner,
          planId,
          term.month(),
          term.onlyMonth(),
          term.active(),
          term.limit(),
          term.identity().name(),
          term.identity().icon());
    } else {
      db.update(
          "update budget_plan_terms set active=?,amount=?,name=?,icon=? where id=? and user_id=?",
          term.active(),
          term.limit(),
          term.identity().name(),
          term.identity().icon(),
          termId,
          owner);
      db.update("delete from budget_plan_categories where user_id=? and term_id=?", owner, termId);
    }
    for (UUID categoryId : term.scope().categoryIds()) {
      db.update(
          "insert into budget_plan_categories(term_id,user_id,category_id) values(?,?,?)",
          termId,
          owner,
          categoryId);
    }
  }

  @Override
  public void deleteException(UUID owner, UUID planId, LocalDate month) {
    db.update(
        "delete from budget_plan_terms where user_id=? and plan_id=? and month=? and only_month",
        owner,
        planId,
        month);
  }

  @Override
  public void deleteFutureTerms(UUID owner, UUID planId, LocalDate month) {
    db.update(
        """
        delete from budget_plan_terms
        where user_id=? and plan_id=? and (month>? or (month=? and only_month))
        """,
        owner,
        planId,
        month,
        month);
  }
}
