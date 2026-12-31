package com.nummivio.features;

import com.nummivio.domain.BudgetIdentity;
import com.nummivio.domain.BudgetScope;
import com.nummivio.domain.BudgetTimeline;
import com.nummivio.domain.BudgetTimeline.Term;
import com.nummivio.infrastructure.JdbcCategoryTree;
import com.nummivio.infrastructure.Quotas;
import java.time.LocalDate;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import static com.nummivio.features.Planning.*;

/** Persistent monthly budgets. Terms change the limit and scope from a month,
 * while exact-month exceptions never materialize months or alter the ledger. */
@Service @Transactional
class BudgetPlans {
  private final JdbcTemplate j;
  private final Quotas quotas;
  BudgetPlans(JdbcTemplate j,Quotas quotas){this.j=j;this.quotas=quotas;}

  private static final String ROWS="""
    with period as (select ?::date as month)
    select p.id,p.id as "planId",'MONTHLY' as "kind",t.name,t.icon,to_char(r.month,'YYYY-MM') as month,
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
        coalesce(sum(tx.amount) filter(where tx.date>(now() at time zone coalesce((select timezone from users where id=p.user_id),'Asia/Ho_Chi_Minh'))::date),0) planned
      from family f join transactions tx on tx.category_id=f.id
      where tx.user_id=p.user_id and tx.type='EXPENSE' and tx.date>=r.month and tx.date<r.month+interval '1 month'
    ) s where p.user_id=? and t.active
    """;
  private static final String TERMS="""
    select t.id,t.plan_id,t.month,t.only_month,t.active,t.amount,t.name,t.icon,
      (select string_agg(c.category_id::text,',' order by c.category_id)
       from budget_plan_categories c where c.term_id=t.id and c.user_id=t.user_id) ids
    from budget_plan_terms t where t.user_id=?
    """;

  @Transactional(readOnly=true)
  public Object list(UUID owner,String selected){return rows(ROWS+" order by p.id",month(selected),owner);}
  private Map<String,Object> row(UUID owner,UUID plan,LocalDate selected){
    return one(rows(ROWS+" and p.id=?",selected,owner,plan));
  }
  private List<Map<String,Object>> rows(String query,Object...params){
    var rows=j.queryForList(query,params);
    for(var r:rows){
      var ids=List.of(((String)r.get("categoryIds")).split(","));
      r.put("categoryIds",ids);r.put("categoryId",ids.size()==1?ids.getFirst():null);
    }
    return rows;
  }
  private record PlanTerm(UUID plan,Term term){}
  private List<PlanTerm> terms(UUID owner){
    return j.query(TERMS,(r,i)->new PlanTerm(r.getObject("plan_id",UUID.class),
      new Term(r.getObject("id",UUID.class),r.getObject("month",LocalDate.class),r.getBoolean("only_month"),r.getBoolean("active"),
        r.getLong("amount"),new BudgetIdentity(r.getString("name"),r.getString("icon")),
        new BudgetScope(Arrays.stream(r.getString("ids").split(",")).map(UUID::fromString).toList()))),owner);
  }
  private Map<UUID,List<Term>> byPlan(UUID owner){
    var all=new HashMap<UUID,List<Term>>();
    for(var r:terms(owner))all.computeIfAbsent(r.plan(),k->new ArrayList<>()).add(r.term());
    return all;
  }
  private Term current(UUID owner,UUID plan,LocalDate selected){
    var list=byPlan(owner).get(plan);
    if(list==null)throw missing();
    return new BudgetTimeline(list).effective(selected).filter(Term::active).orElseThrow(Planning::missing);
  }
  /** Owner advisory lock must be held by callers, so legacy and recurring writes
   * cannot race into duplicate exact-category coverage. */
  void assertNoConflicts(UUID owner){
    var all=new ArrayList<BudgetTimeline.Allocation>();
    for(var terms:byPlan(owner).values())all.addAll(new BudgetTimeline(terms).allocations());
    all.addAll(j.query("select month,category_id from budget_categories where user_id=?",(r,i)->{
      var start=r.getObject(1,LocalDate.class);
      return new BudgetTimeline.Allocation(r.getObject(2,UUID.class),start,start.plusMonths(1));
    },owner));
    try{BudgetTimeline.validateNoConflicts(all);}
    catch(IllegalArgumentException ex){throw new ResponseStatusException(HttpStatus.CONFLICT,"Conflicting or invalid record");}
  }
  private static BudgetIdentity identity(Map<String,Object> b,BudgetIdentity fallback){
    return new BudgetIdentity(b.containsKey("name")?BudgetIdentity.supplied(b.get("name")):fallback.name(),
      b.containsKey("icon")?BudgetIdentity.supplied(b.get("icon")):fallback.icon());
  }
  private static BudgetScope scope(Map<String,Object>b,BudgetScope fallback){
    var requested=JdbcPlanning.requestedScope(b);
    return requested==null?fallback:requested;
  }
  private static boolean onlyMonth(Object apply){
    check("MONTH".equals(apply)||"FUTURE".equals(apply));
    return "MONTH".equals(apply);
  }
  private void saveTerm(UUID owner,UUID plan,Term term){
    var existing=j.queryForList("select id from budget_plan_terms where user_id=? and plan_id=? and month=? and only_month=?",
        UUID.class,owner,plan,term.month(),term.onlyMonth());
    UUID id=existing.isEmpty()?term.id():existing.getFirst();
    if(existing.isEmpty()){
      quotas.requireRoom(owner,Quotas.Kind.BUDGET_PLAN_TERMS);
      j.update("insert into budget_plan_terms(id,user_id,plan_id,month,only_month,active,amount,name,icon) values(?,?,?,?,?,?,?,?,?)",
        id,owner,plan,term.month(),term.onlyMonth(),term.active(),term.limit(),term.identity().name(),term.identity().icon());
    }else{
      j.update("update budget_plan_terms set active=?,amount=?,name=?,icon=? where id=? and user_id=?",
          term.active(),term.limit(),term.identity().name(),term.identity().icon(),id,owner);
      j.update("delete from budget_plan_categories where user_id=? and term_id=?",owner,id);
    }
    for(UUID category:term.scope().categoryIds())
      j.update("insert into budget_plan_categories(term_id,user_id,category_id) values(?,?,?)",id,owner,category);
  }
  private UUID newPlan(UUID owner,Term initial){
    quotas.requireRoom(owner,Quotas.Kind.BUDGET_PLANS);
    UUID plan=UUID.randomUUID();
    j.update("insert into budget_plans(id,user_id) values(?,?)",plan,owner);
    saveTerm(owner,plan,initial);
    assertNoConflicts(owner);
    return plan;
  }
  public Object create(UUID owner,Map<String,Object> b){
    JdbcCategoryTree.lock(j,owner,true);
    var start=month(String.valueOf(b.get("month")));var scope=scope(b,null);check(scope!=null);
    scope.validate(JdbcCategoryTree.load(j,owner,null),List.of());
    var term=new Term(UUID.randomUUID(),start,false,true,money(b.get("limit")),identity(b,new BudgetIdentity(null,null)),scope);
    return row(owner,newPlan(owner,term),start);
  }
  public Object update(UUID owner,UUID plan,String selected,Map<String,Object> b){
    JdbcCategoryTree.lock(j,owner,true);
    var date=month(selected);var old=current(owner,plan,date);boolean only=onlyMonth(b.get("apply"));
    var scope=scope(b,old.scope());scope.validate(JdbcCategoryTree.load(j,owner,null),old.scope().categoryIds());
    var term=new Term(UUID.randomUUID(),date,only,true,b.containsKey("limit")?money(b.get("limit")):old.limit(),identity(b,old.identity()),scope);
    // Applying to the selected month and later replaces this month's exception;
    // independently planned future terms and exceptions remain intact.
    if(!only)j.update("delete from budget_plan_terms where user_id=? and plan_id=? and month=? and only_month",owner,plan,date);
    saveTerm(owner,plan,term);assertNoConflicts(owner);return row(owner,plan,date);
  }
  public void stop(UUID owner,UUID plan,String selected,String apply){
    JdbcCategoryTree.lock(j,owner,true);
    var date=month(selected);var old=current(owner,plan,date);boolean only=onlyMonth(apply);
    // A future stop is explicit: remove later planned terms, but preserve
    // every month before the selected one and retain a disabled term here.
    if(!only)j.update("delete from budget_plan_terms where user_id=? and plan_id=? and (month>? or (month=? and only_month))",owner,plan,date,date);
    saveTerm(owner,plan,new Term(UUID.randomUUID(),date,only,false,old.limit(),old.identity(),old.scope()));
  }
  /** Explicitly convert a legacy one-month limit into an ongoing definition.
   * The selected month keeps its financial values and categories. */
  public Object promote(UUID owner,UUID budget,Map<String,Object>b){
    JdbcCategoryTree.lock(j,owner,true);
    var old=one(j.queryForList("select month,amount,name,icon from budgets where user_id=? and id=? for update",owner,budget));
    var date=((java.sql.Date)old.get("month")).toLocalDate();
    var ids=j.queryForList("select category_id from budget_categories where user_id=? and budget_id=?",UUID.class,owner,budget);
    var scope=scope(b,new BudgetScope(ids));scope.validate(JdbcCategoryTree.load(j,owner,null),ids);
    var term=new Term(UUID.randomUUID(),date,false,true,b.containsKey("limit")?money(b.get("limit")):((Number)old.get("amount")).longValue(),
      identity(b,new BudgetIdentity((String)old.get("name"),(String)old.get("icon"))),scope);
    j.update("delete from budgets where user_id=? and id=?",owner,budget);
    return row(owner,newPlan(owner,term),date);
  }
}
