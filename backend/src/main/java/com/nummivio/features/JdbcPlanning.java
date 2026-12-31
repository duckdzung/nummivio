package com.nummivio.features;
import com.nummivio.domain.BudgetScope;
import com.nummivio.domain.BudgetIdentity;
import com.nummivio.infrastructure.JdbcCategoryTree;
import com.nummivio.infrastructure.Quotas;
import java.time.*;import java.util.*;import java.security.Principal;
import org.springframework.jdbc.core.JdbcTemplate;import org.springframework.web.bind.annotation.*;import org.springframework.http.*;import org.springframework.web.server.ResponseStatusException;import org.springframework.transaction.annotation.Transactional;

import static com.nummivio.features.Planning.*;
@org.springframework.stereotype.Service @Transactional
class JdbcPlanning implements PlanningOperations {
 final JdbcTemplate j;final Quotas quotas;final BudgetPlans plans;JdbcPlanning(JdbcTemplate j,Quotas quotas,BudgetPlans plans){this.j=j;this.quotas=quotas;this.plans=plans;}
 static String icon(Object v){String icon=Objects.toString(v,"🎯");check(icon.length()<=64);return icon;}
 static final String B="""
     select b.id,b.name,b.icon,b.category_id as "categoryId",to_char(b.month,'YYYY-MM') as month,b.amount as "limit",
            scope.ids as "categoryIds",s.spent,s.planned,b.amount-s.spent as remaining
     from budgets b cross join lateral (
       select string_agg(bc.category_id::text,',' order by bc.category_id) ids
       from budget_categories bc where bc.budget_id=b.id
     ) scope cross join lateral (
       with recursive family(id) as (
         select bc.category_id from budget_categories bc where bc.budget_id=b.id
         union select c.id from categories c join family f on c.parent_id=f.id where c.user_id=b.user_id
       )
       select coalesce(sum(t.amount),0) spent,coalesce(sum(t.amount) filter(where t.date>(now() at time zone coalesce((select timezone from users where id=b.user_id),'Asia/Ho_Chi_Minh'))::date),0) planned from family f join transactions t on t.category_id=f.id
       where t.user_id=b.user_id and t.type='EXPENSE' and t.date>=b.month and t.date<b.month+interval '1 month'
     ) s where b.user_id=?
     """;

 private List<Map<String,Object>> budgetRows(String sql, Object... args) {
   var rows=j.queryForList(sql,args);
   for(var row:rows) {
     String ids=(String) row.get("categoryIds");
     if(ids==null || ids.isEmpty())throw new IllegalStateException("Missing budget membership");
     row.put("categoryIds",List.of(ids.split(",")));
   }
   return rows;
 }

 static BudgetScope requestedScope(Map<String,Object> command) {
   Object raw=command.get("categoryIds"), legacy=command.get("categoryId");
   if(raw==null && legacy==null)return null;
   List<UUID> ids=null;
   if(raw!=null){
     check(raw instanceof List<?>);
     ids=((List<?>)raw).stream().map(Planning::id).toList();
   }
   return BudgetScope.of(legacy==null?null:id(legacy),ids);
 }

 private List<UUID> scopeIds(UUID owner, UUID budget) {
   return j.queryForList("select category_id from budget_categories where user_id=? and budget_id=? order by category_id",
       UUID.class,owner,budget);
 }
 private void insertScope(UUID owner,UUID budget,LocalDate month,BudgetScope scope) {
   for(UUID category:scope.categoryIds())
     j.update("insert into budget_categories(budget_id,user_id,month,category_id) values(?,?,?,?)",
         budget,owner,month,category);
 }

 public Object budgets(UUID owner,String month){
   return budgetRows(B+" and b.month=? order by b.id",owner,month(month));
 }

 public Object budget(UUID owner,Map<String,Object> b) {
   var scope=requestedScope(b);
   check(scope!=null);
   LocalDate month=month(String.valueOf(b.get("month")));
   long limit=money(b.get("limit"));
   var identity=new BudgetIdentity(b.containsKey("name")?BudgetIdentity.supplied(b.get("name")):null,
       b.containsKey("icon")?BudgetIdentity.supplied(b.get("icon")):null);
   JdbcCategoryTree.lock(j,owner,true);
   scope.validate(JdbcCategoryTree.load(j,owner,null),List.of());
   quotas.requireRoom(owner,Quotas.Kind.BUDGETS);
   UUID k=UUID.randomUUID();
   j.update("insert into budgets(id,user_id,category_id,month,amount,name,icon) values(?,?,?,?,?,?,?)",
       k,owner,scope.legacyId(),month,limit,identity.name(),identity.icon());
   insertScope(owner,k,month,scope);plans.assertNoConflicts(owner);
   return one(budgetRows(B+" and b.id=?",owner,k));
 }

 public Object budget(UUID owner,UUID k,Map<String,Object>b) {
   JdbcCategoryTree.lock(j,owner,true);
   var original=one(j.queryForList("select month,amount,name,icon from budgets where id=? and user_id=? for update",k,owner));
   LocalDate month=((java.sql.Date)original.get("month")).toLocalDate();
   long limit=b.containsKey("limit")?money(b.get("limit")):((Number)original.get("amount")).longValue();
   var identity=new BudgetIdentity(b.containsKey("name")?BudgetIdentity.supplied(b.get("name")):(String)original.get("name"),
       b.containsKey("icon")?BudgetIdentity.supplied(b.get("icon")):(String)original.get("icon"));
   // Editing membership keeps the budget ID/month; changing a period requires a separate budget.
   if(b.containsKey("month"))check(month.equals(month(String.valueOf(b.get("month")))));
   var requested=requestedScope(b);
   if(requested!=null){
     var old=scopeIds(owner,k);
     requested.validate(JdbcCategoryTree.load(j,owner,null),old);
     if(!new HashSet<>(old).equals(new HashSet<>(requested.categoryIds()))){
       j.update("update budgets set category_id=?,amount=?,name=?,icon=? where id=? and user_id=?",requested.legacyId(),limit,identity.name(),identity.icon(),k,owner);
       j.update("delete from budget_categories where budget_id=? and user_id=?",k,owner);
       insertScope(owner,k,month,requested);plans.assertNoConflicts(owner);
       return one(budgetRows(B+" and b.id=?",owner,k));
     }
   }
   j.update("update budgets set amount=?,name=?,icon=? where id=? and user_id=?",limit,identity.name(),identity.icon(),k,owner);
   return one(budgetRows(B+" and b.id=?",owner,k));
 }

 public void db(UUID owner,UUID k){
   JdbcCategoryTree.lock(j,owner,true);
   if(j.update("delete from budgets where user_id=? and id=?",owner,k)==0)throw missing();
 }
 static final String G="select g.id,name,target_amount as \"targetAmount\",target_date as \"targetDate\",icon,coalesce((select sum(amount) from contributions where goal_id=g.id),0) as \"savedAmount\" from goals g where user_id=?";
 public Object goals(UUID owner){return j.queryForList(G+" order by target_date,id",owner);}
 Map<String,Object> goal(UUID owner,UUID k){return one(j.queryForList(G+" and id=?",owner,k));}
 public Object create(UUID owner,Map<String,Object>b){UUID k=UUID.randomUUID();String name=Objects.toString(b.get("name"),"").strip();check(!name.isBlank()&&name.length()<=128);quotas.requireRoom(owner,Quotas.Kind.GOALS);j.update("insert into goals values(?,?,?,?,?,?)",k,owner,name,money(b.get("targetAmount")),day(b.get("targetDate")),icon(b.get("icon")));return goal(owner,k);}
 public Object update(UUID owner,UUID k,Map<String,Object>b){var v=goal(owner,k);v.putAll(b);String name=Objects.toString(v.get("name"),"").strip();check(!name.isBlank()&&name.length()<=128);j.update("update goals set name=?,target_amount=?,target_date=?,icon=? where id=? and user_id=?",name,money(v.get("targetAmount")),day(v.get("targetDate")),icon(v.get("icon")),k,owner);return goal(owner,k);}
 public void dg(UUID owner,UUID k){if(j.update("delete from goals where id=? and user_id=?",k,owner)==0)throw missing();}
 public Object contributions(UUID owner,UUID k){goal(owner,k);return j.queryForList("select id,amount,date from contributions where goal_id=? order by date desc,id",k);}
 public Object add(UUID owner,UUID k,Map<String,Object>b){goal(owner,k);quotas.requireRoom(owner,Quotas.Kind.CONTRIBUTIONS);j.update("insert into contributions(goal_id,amount,date) values(?,?,?)",k,money(b.get("amount")),day(b.get("date")));return goal(owner,k);}
 public void dc(UUID owner,UUID k,UUID c){goal(owner,k);if(j.update("delete from contributions where goal_id=? and id=?",k,c)==0)throw missing();}
}
