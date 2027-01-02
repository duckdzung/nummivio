package com.nummivio.infrastructure;

import com.nummivio.application.Catalog;
import com.nummivio.domain.CategoryTree;
import com.nummivio.domain.Entry;
import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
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

  private static final String WALLETS =
      """
      select w.id,w.name,w.type,w.icon,w.archived,w.opening_balance,
             w.bank_name,w.rate_bps,w.term_months,w.start_date,w.maturity_date,
             w.principal,w.closed_date,w.actual_interest,
             w.opening_balance + coalesce((
               select sum(case when t.to_wallet_id=w.id then t.amount
                               when t.type in ('TRANSFER','EXPENSE') then -t.amount
                               else t.amount end)
               from transactions t where t.user_id=w.user_id and (t.wallet_id=w.id or t.to_wallet_id=w.id)
             ),0) as balance
      from wallets w where w.user_id=?
      """;
  private static final String CATEGORIES =
      "select id,name,type,icon,parent_id,archived from categories where user_id=?";

  private static final RowMapper<WalletView> WALLET =
      (row, index) ->
          new WalletView(
              row.getObject("id", UUID.class),
              row.getString("name"),
              row.getString("type"),
              row.getString("icon"),
              row.getBoolean("archived"),
              row.getLong("opening_balance"),
              row.getBigDecimal("balance"),
              row.getString("bank_name"),
              row.getObject("rate_bps", Integer.class),
              row.getObject("term_months", Integer.class),
              row.getObject("start_date", LocalDate.class),
              row.getObject("maturity_date", LocalDate.class),
              row.getObject("principal", Long.class),
              row.getObject("closed_date", LocalDate.class),
              row.getObject("actual_interest", Long.class));

  private static final RowMapper<CategoryView> CATEGORY =
      (row, index) ->
          new CategoryView(
              row.getObject("id", UUID.class),
              row.getString("name"),
              row.getString("type"),
              row.getString("icon"),
              row.getObject("parent_id", UUID.class),
              row.getBoolean("archived"));

  private static void validateName(String name) {
    if (name == null || name.isBlank() || name.length() > 100) throw new IllegalArgumentException();
  }

  private static void validateIcon(String icon) {
    if (icon != null && icon.length() > 64) throw new IllegalArgumentException();
  }

  @Override
  public List<WalletView> wallets(UUID owner) {
    return db.query(WALLETS + " order by w.archived,w.created_at,w.id", WALLET, owner);
  }

  @Override
  public WalletView saveWallet(UUID owner, UUID id, Wallet change) {
    validateIcon(change.icon());
    if (id == null || change.name() != null) validateName(change.name());
    if (id == null || change.type() != null) {
      if (change.type() == null
          || !Set.of("CASH", "BANK", "E_WALLET", "OTHER").contains(change.type()))
        throw new IllegalArgumentException();
    }
    if (change.hasSavings()) throw new IllegalArgumentException();
    if (id == null) {
      long initial = change.openingBalance() == null ? 0 : change.openingBalance();
      if (initial < -Entry.MAX || initial > Entry.MAX) throw new IllegalArgumentException();
      quotas.requireRoom(owner, Quotas.Kind.WALLETS);
      id = UUID.randomUUID();
      db.update(
          "insert into wallets(id,user_id,name,type,opening_balance,icon) values(?,?,?,?,?,?)",
          id,
          owner,
          change.name().trim(),
          change.type(),
          initial,
          change.icon());
    } else {
      if (change.openingBalance() != null) throw new IllegalArgumentException();
      if (db.update(
          "update wallets set name=coalesce(?,name),type=coalesce(?,type),icon=coalesce(?,icon),"
              + "archived=coalesce(?,archived) where user_id=? and id=? and type<>'SAVINGS'",
          change.name(), change.type(), change.icon(), change.archived(), owner, id) == 0)
        throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Editable wallet not found");
    }
    return wallet(owner, id);
  }

  WalletView wallet(UUID owner, UUID id) {
    return db.query(WALLETS + " and w.id=? for update", WALLET, owner, id).stream()
        .findFirst().orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Wallet not found"));
  }

  @Override
  public List<CategoryView> categories(UUID owner) {
    return db.query(CATEGORIES + " order by archived,type,name,id", CATEGORY, owner);
  }

  @Override
  public CategoryView saveCategory(UUID owner, UUID id, Category change) {
    validateIcon(change.icon());
    if (id == null || change.name() != null) validateName(change.name());
    if (change.type() != null && !Set.of("INCOME", "EXPENSE").contains(change.type()))
      throw new IllegalArgumentException();
    JdbcCategoryTree.lockForChange(db, owner);
    var tree = JdbcCategoryTree.load(db, owner, null);
    boolean create = id == null;
    if (create) {
      quotas.requireRoom(owner, Quotas.Kind.CATEGORIES);
      id = UUID.randomUUID();
    }
    var old = tree.get(id);
    if (!create && old == null)
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Category not found");
    String type = old == null ? change.type() : old.type();
    if (type == null) throw new IllegalArgumentException();
    if (old != null && change.type() != null && !type.equals(change.type()))
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Category type cannot change");
    UUID parent = create || change.parentSpecified() ? change.parentId() : old.parentId();
    boolean archived =
        change.archived() == null ? old != null && old.archived() : change.archived();
    var next = new CategoryTree.Node(id, type, parent, archived);
    tree.checkChange(next);
    checkActiveRules(owner, tree, old, next);
    if (create) {
      db.update(
          "insert into categories(id,user_id,name,type,icon,parent_id,archived)"
              + " values(?,?,?,?,?,?,?)",
          id,
          owner,
          change.name().trim(),
          type,
          change.icon(),
          parent,
          archived);
    } else {
      db.update(
          """
          update categories set name=coalesce(?,name),icon=coalesce(?,icon),parent_id=?,archived=?
          where user_id=? and id=?
          """,
          change.name() == null ? null : change.name().trim(),
          change.icon(),
          parent,
          archived,
          owner,
          id);
    }
    return db.queryForObject(CATEGORIES + " and id=?", CATEGORY, owner, id);
  }

  private void checkActiveRules(
      UUID owner, CategoryTree tree, CategoryTree.Node old, CategoryTree.Node next) {
    var parent = next.parentId();
    boolean becomesGroup =
        parent != null
            && (old == null || !Objects.equals(parent, old.parentId()))
            && tree.accepts(parent, next.type(), false);
    boolean retiresCategory = old != null && !old.archived() && next.archived();
    if (becomesGroup && JdbcCategoryTree.hasActiveRule(db, owner, parent)
        || retiresCategory && JdbcCategoryTree.hasActiveRule(db, owner, next.id()))
      throw new ResponseStatusException(
          HttpStatus.CONFLICT, "Update or pause the recurring rule first");
  }

  @Override
  public List<TagView> tags(UUID owner) {
    return db.query(
        "select id,name from tags where user_id=? order by name",
        (row, index) -> new TagView(row.getObject("id", UUID.class), row.getString("name")),
        owner);
  }

  @Override
  public TagView saveTag(UUID owner, Tag tag) {
    validateName(tag.name());
    quotas.requireRoom(owner, Quotas.Kind.TAGS);
    UUID id = UUID.randomUUID();
    db.update("insert into tags(id,user_id,name) values(?,?,?)", id, owner, tag.name().trim());
    return new TagView(id, tag.name().trim());
  }

  @Override
  public void deleteTag(UUID owner, UUID id) {
    if (db.update("delete from tags where user_id=? and id=?", owner, id) == 0)
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Tag not found");
  }
}
