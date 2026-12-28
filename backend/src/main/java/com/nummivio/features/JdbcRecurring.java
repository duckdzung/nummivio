package com.nummivio.features;
import com.nummivio.application.Ledger;
import com.nummivio.domain.Entry;
import com.nummivio.infrastructure.JdbcCategoryTree;
import com.nummivio.infrastructure.Quotas;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.security.Principal;
import java.time.LocalDate;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;

@org.springframework.stereotype.Service @Transactional
class JdbcRecurring implements RecurringOperations {
 final JdbcTemplate db; final Ledger ledger; final ObjectMapper json; final Quotas quotas;
 JdbcRecurring(JdbcTemplate db,Ledger ledger,ObjectMapper json,Quotas quotas){this.quotas=quotas;this.db=db;this.ledger=ledger;this.json=json;}
 static final String projection="select id,template::text,frequency,next_date,active from recurring where user_id=?";

 public Entry decode(String s){try{return json.readValue(s,Entry.class);}catch(Exception e){throw new IllegalArgumentException("Invalid template");}}
 String encode(Entry e){try{return json.writeValueAsString(e);}catch(Exception ex){throw new IllegalArgumentException("Invalid template");}}
 List<Rule> read(String sql,Object... args){return db.query(sql,(r,i)->new Rule(r.getObject(1,UUID.class),decode(r.getString(2)),Recurrence.Frequency.valueOf(r.getString(3)),r.getObject(4,LocalDate.class),r.getBoolean(5)),args);}
 public List<Rule> list(UUID owner){return read(projection+" order by next_date,id",owner);}
 public Rule create(UUID owner,Map<String,Object>b){return write(owner,null,b);}
 public Rule update(UUID owner,UUID id,Map<String,Object>b){return write(owner,id,b);}
 Rule write(UUID u,UUID id,Map<String,Object>b){
  JdbcCategoryTree.lock(db,u,false);
  Rule old=id==null?null:read(projection+" and id=? for update",u,id).stream().findFirst().orElseThrow(Planning::missing);
  Entry e=b.containsKey("transaction")?json.convertValue(b.get("transaction"),Entry.class):old==null?null:old.transaction();
  Planning.check(e!=null);
  var frequency=Recurrence.Frequency.valueOf(Objects.toString(b.getOrDefault("frequency",old==null?null:old.frequency()),""));
  LocalDate next=Planning.day(b.getOrDefault("nextDate",old==null?null:old.nextDate()));
  Object a=b.getOrDefault("active",old==null||old.active()); Planning.check(a instanceof Boolean);boolean active=(Boolean)a;
  // Pausing a legacy rule must remain possible even if a reference was later archived.
  if (old == null || active || b.containsKey("transaction")) {
    UUID retained = old != null && !active ? old.transaction().categoryId() : null;
    ledger.validate(u, e, retained);
  }
  if(old==null){quotas.requireRoom(u,Quotas.Kind.RECURRING);id=UUID.randomUUID();db.update("insert into recurring(id,user_id,template,frequency,next_date,active,anchor_day) values(?,?,?::jsonb,?,?,?,?)",id,u,encode(e),frequency.name(),next,active,next.getDayOfMonth());}
  else db.update("update recurring set template=?::jsonb,frequency=?,next_date=?,active=?,anchor_day=case when next_date<>? then ? else anchor_day end where id=? and user_id=?",encode(e),frequency.name(),next,active,next,next.getDayOfMonth(),id,u);
  return new Rule(id,e,frequency,next,active);
 }
 public void delete(UUID owner,UUID id){if(db.update("delete from recurring where id=? and user_id=?",id,owner)!=1)throw Planning.missing();}
}
