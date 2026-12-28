package com.nummivio.features;
import com.nummivio.application.Ledger;
import com.nummivio.domain.Entry;
import com.nummivio.infrastructure.JdbcCategoryTree;
import java.util.*;
import java.time.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

@Component
class RecurringScheduler {
 final JdbcTemplate db; final TransactionTemplate tx; final Ledger ledger;final RecurringOperations api;
 RecurringScheduler(JdbcTemplate db,TransactionTemplate tx,Ledger ledger,RecurringOperations api){this.db=db;this.tx=tx;this.ledger=ledger;this.api=api;}
 static final String due=" from recurring r join users u on r.user_id=u.id where r.active and r.next_date <= (now() at time zone u.timezone)::date";
 @Scheduled(fixedDelayString="${nummivio.recurring.interval:60000}") public void tick(){
  record Candidate(UUID id,UUID user,String version){}
  // Take turns between owners, so one account with many overdue rules cannot delay the others.
  var candidates=db.query("select id,user_id,version from (select r.id,r.user_id,r.xmin::text as version,r.next_date,"
      +"row_number() over(partition by r.user_id order by r.next_date,r.id) as turn"+due+") d order by turn,next_date,id limit 128",
      (r,i)->new Candidate(r.getObject(1,UUID.class),r.getObject(2,UUID.class),r.getString(3)));
  for(var candidate:candidates)try{tx.executeWithoutResult(status->{
   UUID id=candidate.id();
   JdbcCategoryTree.lock(db,candidate.user(),false);
   var rows=db.queryForList("select r.user_id,r.template::text as data,r.frequency,r.next_date,r.anchor_day"+due+" and r.id=? and r.xmin::text=? for update of r skip locked",id,candidate.version());
   if(rows.isEmpty())return;var row=rows.get(0);var user=(UUID)row.get("user_id");Entry e=api.decode((String)row.get("data"));var date=((java.sql.Date)row.get("next_date")).toLocalDate();
   ledger.save(user,null,new Entry(e.type(),e.amount(),e.walletId(),e.toWalletId(),e.categoryId(),date,e.note(),e.tagIds(),Recurrence.occurrence(id,date)));
   db.update("update recurring set next_date=? where id=?",Recurrence.advance(date,Recurrence.Frequency.valueOf((String)row.get("frequency")),((Number)row.get("anchor_day")).intValue()),id);
  });}catch(org.springframework.web.server.ResponseStatusException ex){
    // The owner may already have fixed the rule after validation rolled back.
    if(ex.getStatusCode().is4xxClientError())db.update("update recurring set active=false where id=? and active and xmin::text=?",candidate.id(),candidate.version());else throw ex;
  }
 }
}
