package com.nummivio.features;
import com.nummivio.application.Ledger;
import com.nummivio.domain.Entry;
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
  var ids=db.queryForList("select r.id"+due+" order by r.next_date,r.id limit 128",UUID.class);
  for(UUID id:ids)try{tx.executeWithoutResult(status->{
   var rows=db.queryForList("select r.user_id,r.template::text as data,r.frequency,r.next_date,r.anchor_day"+due+" and r.id=? for update of r skip locked",id);
   if(rows.isEmpty())return;var row=rows.get(0);var user=(UUID)row.get("user_id");Entry e=api.decode((String)row.get("data"));var date=((java.sql.Date)row.get("next_date")).toLocalDate();
   ledger.save(user,null,new Entry(e.type(),e.amount(),e.walletId(),e.toWalletId(),e.categoryId(),date,e.note(),e.tagIds(),Recurrence.occurrence(id,date)));
   db.update("update recurring set next_date=? where id=?",Recurrence.advance(date,Recurrence.Frequency.valueOf((String)row.get("frequency")),((Number)row.get("anchor_day")).intValue()),id);
  });}catch(org.springframework.web.server.ResponseStatusException ex){
    if(ex.getStatusCode().is4xxClientError())db.update("update recurring set active=false where id=? and active",id);else throw ex;
  }
 }
}
