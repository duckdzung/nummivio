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

  private final Quotas quotas;

  public JdbcLedger(JdbcTemplate db, Quotas quotas) {
    this.db = db;
    this.quotas = quotas;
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
      sql += """
           and t.category_id in (
             with recursive family(id) as (
               select id from categories where user_id=? and id=?
               union select c.id from categories c join family f on c.parent_id=f.id where c.user_id=?
             ) select id from family)
          """;
      args.add(owner);
      args.add(category);
      args.add(owner);
    }
    if (search != null && search.length() > 200) throw new IllegalArgumentException("Invalid search");
    if (search != null && !search.isBlank()) {
      sql += """
           and exists(select 1 from unnest(array[
             t.note,
             (select c.name from categories c where c.user_id=t.user_id and c.id=t.category_id),
             (select p.name from categories c join categories p on p.user_id=c.user_id and p.id=c.parent_id
                where c.user_id=t.user_id and c.id=t.category_id),
             (select w.name from wallets w where w.user_id=t.user_id and w.id=t.wallet_id),
             (select w.name from wallets w where w.user_id=t.user_id and w.id=t.to_wallet_id)]) as fields(label)
             where position(nummivio_search_key(?) in nummivio_search_key(fields.label))>0)
          """;
      args.add(search.strip());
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
      quotas.requireRoom(owner, Quotas.Kind.TRANSACTIONS);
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

  public Posted lockPosted(UUID owner, UUID id) {
    JdbcCategoryTree.lock(db, owner, false);
    var result = db.query("""
        select type,amount,wallet_id,to_wallet_id,category_id,date
        from transactions where user_id=? and id=? for update
        """, (r, i) -> new Posted(r.getString(1), r.getLong(2), r.getObject(3, UUID.class),
            r.getObject(4, UUID.class), r.getObject(5, UUID.class),r.getObject(6,java.time.LocalDate.class)), owner, id);
    if (result.isEmpty()) throw missing();
    return result.get(0);
  }

  public void validateReferences(UUID owner, Entry e, UUID retainedCategory, Posted original) {
    // Match restore lock ordering: catalog, then rows (including for transfers without a category).
    JdbcCategoryTree.lock(db, owner, false);
    // Lock old AND new wallets before checking archived status. Removing an old archived wallet
    // would otherwise change its recorded balance even though the replacement wallet is active.
    var ids = new TreeSet<UUID>();
    ids.add(e.walletId());
    if (e.toWalletId() != null) ids.add(e.toWalletId());
    if (original != null) {
      ids.add(original.walletId());
      if (original.toWalletId() != null) ids.add(original.toWalletId());
    }
    var args = new ArrayList<Object>();
    args.add(owner);
    args.addAll(ids);
    List<Boolean> archived = db.query(
        "select archived from wallets where user_id=? and id in ("
        + String.join(",", Collections.nCopies(ids.size(), "?")) + ") order by id for share",
        (r, i) -> r.getBoolean(1), args.toArray());
    if (archived.size() != ids.size())
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid wallet");
    if (archived.contains(true) && (original == null || !original.sameBalanceFields(e)))
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
          "An archived wallet requires keeping the original amount, type and wallets");
    if (archived.contains(true) && original != null && original.date()!=null) {
      var today=db.queryForObject("select (now() at time zone coalesce(timezone,'Asia/Ho_Chi_Minh'))::date from users where id=?",java.time.LocalDate.class,owner);
      if (original.date().isAfter(today)!=e.date().isAfter(today))
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Cannot change the posted/planned state of an archived wallet");
    }
    if (e.categoryId() != null) {
      var tree = JdbcCategoryTree.load(db, owner, e.categoryId());
      if (!tree.accepts(e.categoryId(), e.type(), e.categoryId().equals(retainedCategory)))
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select an active leaf category of the same type");
    }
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
