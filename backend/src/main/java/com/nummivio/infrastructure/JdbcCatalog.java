package com.nummivio.infrastructure;

import com.nummivio.application.Catalog;
import com.nummivio.domain.Entry;
import com.nummivio.domain.CategoryTree;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Repository
@Transactional
public class JdbcCatalog implements Catalog {
  private final JdbcTemplate db;

  private final Quotas quotas;

  public JdbcCatalog(JdbcTemplate db, Quotas quotas) {
    this.db = db;
    this.quotas = quotas;
  }

  static final String W =
      "select w.id,w.name,w.type,w.icon,w.archived,w.opening_balance as"
          + " \"openingBalance\",w.opening_balance+coalesce((select sum(case when"
          + " t.to_wallet_id=w.id then t.amount when t.type in ('TRANSFER','EXPENSE') then"
          + " -t.amount else t.amount end) from transactions t where t.user_id=w.user_id and"
          + " (t.wallet_id=w.id or t.to_wallet_id=w.id) and t.date<=(now() AT TIME ZONE coalesce((select timezone from users where id=w.user_id),'Asia/Ho_Chi_Minh'))::date),0) as balance from wallets w where"
          + " w.user_id=?";
  static final String C =
      "select id,name,type,icon,parent_id as \"parentId\",archived from categories where user_id=?";

  static void valid(String name) {
    if (name == null || name.isBlank() || name.length() > 100) throw new IllegalArgumentException();
  }

  static void icon(String icon) {
    if (icon != null && icon.length() > 64) throw new IllegalArgumentException();
  }

  public Object wallets(UUID u) {
    return db.queryForList(W + " order by w.archived,w.created_at,w.id", u);
  }

  public Object wallet(UUID u, UUID id, Wallet v) {
    icon(v.icon());
    if (id == null || v.name() != null) valid(v.name());
    if (id == null || v.type() != null) {
      if (v.type() == null
          || !Set.of("CASH", "BANK", "E_WALLET", "SAVINGS", "OTHER").contains(v.type()))
        throw new IllegalArgumentException();
    }
    if (id == null) {
      long initial = v.openingBalance() == null ? 0 : v.openingBalance();
      if (initial < -Entry.MAX || initial > Entry.MAX) throw new IllegalArgumentException();
      quotas.requireRoom(u, Quotas.Kind.WALLETS);
      id = UUID.randomUUID();
      db.update(
          "insert into wallets(id,user_id,name,type,opening_balance,icon) values(?,?,?,?,?,?)",
          id,
          u,
          v.name().trim(),
          v.type(),
          initial,
          v.icon());
    } else {
      if (v.openingBalance() != null) throw new IllegalArgumentException();
      db.update(
          "update wallets set"
              + " name=coalesce(?,name),type=coalesce(?,type),icon=coalesce(?,icon),archived=coalesce(?,archived)"
              + " where user_id=? and id=?",
          v.name(),
          v.type(),
          v.icon(),
          v.archived(),
          u,
          id);
    }
    return db.queryForMap(W + " and w.id=?", u, id);
  }

  public Object categories(UUID u) {
    return db.queryForList(C + " order by archived,type,name,id", u);
  }

  public Object category(UUID u, UUID id, Category v) {
    icon(v.icon());
    if (id == null || v.name() != null) valid(v.name());
    if (v.type() != null && !Set.of("INCOME", "EXPENSE").contains(v.type()))
      throw new IllegalArgumentException();
    JdbcCategoryTree.lock(db, u, true);
    var tree = JdbcCategoryTree.load(db, u, null);
    boolean create = id == null;
    if (create) {
      quotas.requireRoom(u, Quotas.Kind.CATEGORIES);
      id = UUID.randomUUID();
    }
    var old = tree.get(id);
    if (!create && old == null)
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Category not found");
    String type = old == null ? v.type() : old.type();
    if (type == null) throw new IllegalArgumentException();
    if (old != null && v.type() != null && !type.equals(v.type()))
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Category type cannot change");
    UUID parent = create || v.parentSpecified() ? v.parentId() : old.parentId();
    boolean archived = v.archived() == null ? old != null && old.archived() : v.archived();
    tree.checkChange(new CategoryTree.Node(id, type, parent, archived));
    boolean becomesGroup = parent != null && (old == null || !Objects.equals(parent, old.parentId()))
        && tree.accepts(parent, type, false);
    boolean retiresCategory = old != null && !old.archived() && archived;
    if (becomesGroup && JdbcCategoryTree.hasActiveRule(db, u, parent)
        || retiresCategory && JdbcCategoryTree.hasActiveRule(db, u, id))
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Update or pause the recurring rule first");
    if (create) {
      db.update("insert into categories(id,user_id,name,type,icon,parent_id,archived) values(?,?,?,?,?,?,?)",
          id, u, v.name().trim(), type, v.icon(), parent, archived);
    } else {
      db.update("update categories set name=coalesce(?,name),icon=coalesce(?,icon),parent_id=?,archived=?"
          + " where user_id=? and id=?",
          v.name() == null ? null : v.name().trim(), v.icon(), parent, archived, u, id);
    }
    return db.queryForMap(C + " and id=?", u, id);
  }

  public Object tags(UUID u) {
    return db.queryForList("select id,name from tags where user_id=? order by name", u);
  }

  public Object tag(UUID u, Tag t) {
    valid(t.name());
    quotas.requireRoom(u, Quotas.Kind.TAGS);
    UUID id = UUID.randomUUID();
    db.update("insert into tags(id,user_id,name) values(?,?,?)", id, u, t.name().trim());
    return Map.of("id", id, "name", t.name().trim());
  }

  public void deleteTag(UUID u, UUID id) {
    if (db.update("delete from tags where user_id=? and id=?", u, id) == 0)
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Tag not found");
  }
}
