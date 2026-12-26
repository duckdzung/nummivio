package com.nummivio.features;

import java.time.LocalDate;
import java.security.Principal;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

@org.springframework.stereotype.Service
@org.springframework.transaction.annotation.Transactional(readOnly=true,isolation=org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
class JdbcReports implements ReportOperations {
 private final JdbcTemplate db;
 JdbcReports(JdbcTemplate db){this.db=db;}
 public Map<String,Object> summary(UUID user,LocalDate from,LocalDate to){
  Planning.check(!from.isAfter(to));
  String totals="coalesce(sum(amount) filter(where type='INCOME'),0) income,coalesce(sum(amount) filter(where type='EXPENSE'),0) expense";
  String scope=" from transactions where user_id=? and date between ? and ? and type in ('INCOME','EXPENSE')";
  var result=db.queryForMap("select "+totals+scope,user,from,to);
  var inc=new java.math.BigDecimal(result.get("income").toString());var exp=new java.math.BigDecimal(result.get("expense").toString());result.put("net",inc.subtract(exp));
  result.put("byIncomeCategory",db.queryForList("select category_id as \"categoryId\",sum(amount) amount"+scope+" and type='INCOME' group by category_id order by amount desc",user,from,to));
  result.put("byCategory",db.queryForList("select category_id as \"categoryId\",sum(amount) amount"+scope+" and type='EXPENSE' group by category_id order by amount desc",user,from,to));
  // A second projection, not additional expenses: each posting contributes to exactly one root.
  result.put("byParentCategory",db.queryForList("""
      with recursive families(id,root) as (
        select id,id from categories where user_id=? and parent_id is null
        union select c.id,f.root from categories c join families f on c.parent_id=f.id where c.user_id=?
      )
      select coalesce(f.root,t.category_id) as "categoryId",sum(t.amount) as amount
        from transactions t left join families f on t.category_id=f.id
        where t.user_id=? and t.type='EXPENSE' and t.date between ? and ?
        group by coalesce(f.root,t.category_id) order by amount desc,"categoryId"
      """,user,user,user,from,to));
  result.put("byDay",db.queryForList("select date,"+totals+scope+" group by date order by date",user,from,to));
  var wallets=db.queryForList("""
   select w.id as "walletId",w.opening_balance+coalesce(sum(case when t.type='TRANSFER' and t.to_wallet_id=w.id then t.amount when t.type in ('EXPENSE','TRANSFER') then -t.amount else t.amount end) filter(where t.date<=(now() at time zone coalesce((select timezone from users where id=w.user_id),'Asia/Ho_Chi_Minh'))::date),0) balance,
   coalesce(sum(t.amount) filter(where t.type='INCOME' and t.date between ? and ?),0) income,
   coalesce(sum(t.amount) filter(where t.type='EXPENSE' and t.date between ? and ?),0) expense
   from wallets w left join transactions t on t.user_id=w.user_id and (w.id=t.wallet_id or w.id=t.to_wallet_id)
   where w.user_id=? group by w.id order by w.name,w.id
   """,from,to,from,to,user);
  result.put("byWallet",wallets);result.put("balance",wallets.stream().map(w->new java.math.BigDecimal(w.get("balance").toString())).reduce(java.math.BigDecimal.ZERO,java.math.BigDecimal::add));return result;
 }
}
