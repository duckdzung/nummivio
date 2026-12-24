package com.nummivio.features;
import java.time.*;import java.util.*;import java.security.Principal;
import org.springframework.jdbc.core.JdbcTemplate;import org.springframework.web.bind.annotation.*;import org.springframework.http.*;import org.springframework.web.server.ResponseStatusException;import org.springframework.transaction.annotation.Transactional;

import static com.nummivio.features.Planning.*;
@org.springframework.stereotype.Service @Transactional
class JdbcPlanning implements PlanningOperations {
 final JdbcTemplate j;JdbcPlanning(JdbcTemplate j){this.j=j;}
 static final String B="""
     select b.id,b.category_id as "categoryId",to_char(b.month,'YYYY-MM') as month,b.amount as "limit",
            s.spent,b.amount-s.spent as remaining
     from budgets b cross join lateral (
       with recursive family(id) as (
         select b.category_id
         union select c.id from categories c join family f on c.parent_id=f.id where c.user_id=b.user_id
       )
       select coalesce(sum(t.amount),0) spent from family f join transactions t on t.category_id=f.id
       where t.user_id=b.user_id and t.type='EXPENSE' and t.date>=b.month and t.date<b.month+interval '1 month'
     ) s where b.user_id=?
     """;
 public Object budgets(UUID owner,String month){return j.queryForList(B+" and month=? order by b.id",owner,month(month));}
 public Object budget(UUID owner,Map<String,Object> b){UUID c=id(b.get("categoryId")),k=UUID.randomUUID();int n=j.update("insert into budgets(id,user_id,category_id,month,amount) select ?,user_id,id,?,? from categories where user_id=? and id=? and type='EXPENSE' and not archived",k,month(String.valueOf(b.get("month"))),money(b.get("limit")),owner,c);check(n==1);return one(j.queryForList(B+" and b.id=?",owner,k));}
 public Object budget(UUID owner,UUID k,Map<String,Object>b){j.update("update budgets set amount=? where id=? and user_id=?",money(b.get("limit")),k,owner);return one(j.queryForList(B+" and b.id=?",owner,k));}
 public void db(UUID owner,UUID k){if(j.update("delete from budgets where user_id=? and id=?",owner,k)==0)throw missing();}
 static final String G="select g.id,name,target_amount as \"targetAmount\",target_date as \"targetDate\",icon,coalesce((select sum(amount) from contributions where goal_id=g.id),0) as \"savedAmount\" from goals g where user_id=?";
 public Object goals(UUID owner){return j.queryForList(G+" order by target_date,id",owner);}
 Map<String,Object> goal(UUID owner,UUID k){return one(j.queryForList(G+" and id=?",owner,k));}
 public Object create(UUID owner,Map<String,Object>b){UUID k=UUID.randomUUID();String name=Objects.toString(b.get("name"),"").strip();check(!name.isBlank()&&name.length()<=128);j.update("insert into goals values(?,?,?,?,?,?)",k,owner,name,money(b.get("targetAmount")),day(b.get("targetDate")),Objects.toString(b.get("icon"),"🎯"));return goal(owner,k);}
 public Object update(UUID owner,UUID k,Map<String,Object>b){var v=goal(owner,k);v.putAll(b);String name=Objects.toString(v.get("name"),"").strip();check(!name.isBlank()&&name.length()<=128);j.update("update goals set name=?,target_amount=?,target_date=?,icon=? where id=? and user_id=?",name,money(v.get("targetAmount")),day(v.get("targetDate")),Objects.toString(v.get("icon"),"🎯"),k,owner);return goal(owner,k);}
 public void dg(UUID owner,UUID k){if(j.update("delete from goals where id=? and user_id=?",k,owner)==0)throw missing();}
 public Object contributions(UUID owner,UUID k){goal(owner,k);return j.queryForList("select id,amount,date from contributions where goal_id=? order by date desc,id",k);}
 public Object add(UUID owner,UUID k,Map<String,Object>b){goal(owner,k);j.update("insert into contributions(goal_id,amount,date) values(?,?,?)",k,money(b.get("amount")),day(b.get("date")));return goal(owner,k);}
 public void dc(UUID owner,UUID k,UUID c){goal(owner,k);if(j.update("delete from contributions where goal_id=? and id=?",k,c)==0)throw missing();}
}
