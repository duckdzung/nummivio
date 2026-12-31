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
