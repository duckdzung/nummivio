package com.nummivio.infrastructure;

import com.nummivio.application.port.LedgerStore;
import com.nummivio.domain.Entry;
import java.time.LocalDate;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Repository
@Transactional
public class JdbcLedger implements LedgerStore {
  private final JdbcTemplate db;

  public JdbcLedger(JdbcTemplate db) {
    this.db = db;
  }

  static final String FIELDS =
      "select t.id,t.type,t.amount,t.wallet_id as \"walletId\",t.to_wallet_id as"
          + " \"toWalletId\",t.category_id as \"categoryId\",t.date,t.note,t.created_at as"
          + " \"createdAt\",coalesce((select string_agg(tag_id::text,',' order by tag_id) from"
          + " transaction_tags where transaction_id=t.id),'') as \"tagIds\" from transactions t"
          + " where t.user_id=?";

  List<Map<String, Object>> rows(String sql, Object... args) {
    var result = db.queryForList(sql, args);
    for (var m : result) {
      String s = (String) m.get("tagIds");
      m.put("tagIds", s.isEmpty() ? List.of() : List.of(s.split(",")));
    }
    return result;
  }

  static ResponseStatusException missing() {
    return new ResponseStatusException(HttpStatus.NOT_FOUND, "Record not found");
  }

  public Map<String, Object> get(UUID owner, UUID id) {
    var result = rows(FIELDS + " and t.id=?", owner, id);
    if (result.isEmpty()) throw missing();
    return result.get(0);
  }

  public List<Map<String, Object>> list(
      UUID owner,
      LocalDate from,
      LocalDate to,
      UUID wallet,
      UUID category,
      String search,
      String type,
      UUID tag) {
    String sql = FIELDS;
    List<Object> args = new ArrayList<>();
    args.add(owner);
    if (from != null) {
      sql += " and date>=?";
      args.add(from);
    }
    if (to != null) {
      sql += " and date<=?";
      args.add(to);
    }
    if (wallet != null) {
      sql += " and (wallet_id=? or to_wallet_id=?)";
      args.add(wallet);
      args.add(wallet);
    }
    if (category != null) {
      sql += " and category_id=?";
      args.add(category);
    }
    if (search != null) {
      sql += " and position(lower(?) in lower(coalesce(note,'')))>0";
      args.add(search);
    }
    if (type != null) {
      sql += " and type=?";
      args.add(type);
    }
    if (tag != null) {
      sql +=
          " and exists(select 1 from transaction_tags tt where tt.transaction_id=t.id and"
              + " tt.tag_id=?)";
      args.add(tag);
    }
    return rows(sql + " order by date desc,t.created_at desc,t.id", args.toArray());
  }

  public Optional<UUID> lockRequest(UUID owner, UUID key) {
    db.query(
        "select pg_advisory_xact_lock(hashtextextended(?,0))", rs -> {}, owner.toString() + key);
    var old =
        db.queryForList(
            "select id from transactions where user_id=? and client_request_id=?",
            UUID.class,
            owner,
            key);
    return old.stream().findFirst();
  }

  public UUID write(UUID owner, UUID id, Entry e) {
    if (id == null) {
      id = UUID.randomUUID();
      db.update(
          "insert into"
              + " transactions(id,user_id,type,amount,wallet_id,to_wallet_id,category_id,date,note,client_request_id)"
              + " values(?,?,?,?,?,?,?,?,?,?)",
          id,
          owner,
          e.type(),
          e.amount(),
          e.walletId(),
          e.toWalletId(),
          e.categoryId(),
          e.date(),
          e.note(),
          e.clientRequestId());
    } else if (db.update(
            "update transactions set"
                + " type=?,amount=?,wallet_id=?,to_wallet_id=?,category_id=?,date=?,note=? where"
                + " user_id=? and id=?",
            e.type(),
            e.amount(),
            e.walletId(),
            e.toWalletId(),
            e.categoryId(),
            e.date(),
            e.note(),
            owner,
            id)
        == 0) throw missing();
    db.update("delete from transaction_tags where transaction_id=?", id);
    for (UUID tag : e.tagIds()) db.update("insert into transaction_tags values(?,?)", id, tag);
    return id;
  }

  public void validateReferences(UUID owner, Entry e) {
    check(
        "select id from wallets where user_id=? and id=? and not archived for share",
        owner,
        e.walletId());
    if (e.toWalletId() != null)
      check(
          "select id from wallets where user_id=? and id=? and not archived for share",
          owner,
          e.toWalletId());
    if (e.categoryId() != null)
      check(
          "select id from categories where user_id=? and id=? and type=? and not archived for"
              + " share",
          owner,
          e.categoryId(),
          e.type());
    for (UUID tag : e.tagIds())
      check("select id from tags where user_id=? and id=? for share", owner, tag);
  }

  void check(String sql, Object... args) {
    if (db.queryForList(sql, args).isEmpty())
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid wallet, category or tag");
  }

  public void delete(UUID owner, UUID id) {
    if (db.update("delete from transactions where user_id=? and id=?", owner, id) == 0)
      throw missing();
  }
}
