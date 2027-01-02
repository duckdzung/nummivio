package com.nummivio.infrastructure;

import com.nummivio.application.Ledger.Filters;
import com.nummivio.application.Ledger.Move;
import com.nummivio.application.Ledger.Posting;
import com.nummivio.application.port.LedgerStore;
import com.nummivio.domain.Entry;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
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

  private static final String POSTINGS =
      """
      select t.id,t.type,t.amount,t.wallet_id,t.to_wallet_id,t.category_id,t.date,t.note,t.created_at,t.sort_order,t.interest_for,
             (select string_agg(tag_id::text,',' order by tag_id)
              from transaction_tags where transaction_id=t.id) as tags
      from transactions t where t.user_id=?
      """;

  private static final RowMapper<Posting> POSTING =
      (row, index) -> {
        String tags = row.getString("tags");
        List<UUID> tagIds =
            tags == null
                ? List.of()
                : Arrays.stream(tags.split(",")).map(UUID::fromString).toList();
        return new Posting(
            row.getObject("id", UUID.class),
            row.getString("type"),
            row.getLong("amount"),
            row.getObject("wallet_id", UUID.class),
            row.getObject("to_wallet_id", UUID.class),
            row.getObject("category_id", UUID.class),
            row.getObject("date", LocalDate.class),
            row.getString("note"),
            row.getTimestamp("created_at"),
            tagIds,
            row.getObject("sort_order", Integer.class),
            row.getObject("interest_for", UUID.class));
      };

  private static ResponseStatusException missing() {
    return new ResponseStatusException(HttpStatus.NOT_FOUND, "Record not found");
  }

  @Override
  public Posting get(UUID owner, UUID id) {
    return db.query(POSTINGS + " and t.id=?", POSTING, owner, id).stream()
        .findFirst()
        .orElseThrow(JdbcLedger::missing);
  }

  @Override
  public List<Posting> list(UUID owner, Filters filters) {
    String sql = POSTINGS;
    List<Object> args = new ArrayList<>();
    args.add(owner);
    if (filters.from() != null) {
      sql += " and date>=?";
      args.add(filters.from());
    }
    if (filters.to() != null) {
      sql += " and date<=?";
      args.add(filters.to());
    }
    if (filters.walletId() != null) {
      sql += " and (wallet_id=? or to_wallet_id=?)";
      args.add(filters.walletId());
      args.add(filters.walletId());
    }
    if (filters.categoryId() != null) {
      sql +=
          """
           and t.category_id in (
             with recursive family(id) as (
               select id from categories where user_id=? and id=?
               union select c.id from categories c join family f on c.parent_id=f.id where c.user_id=?
             ) select id from family)
          """;
      args.add(owner);
      args.add(filters.categoryId());
      args.add(owner);
    }
    if (filters.search() != null && !filters.search().isBlank()) {
      sql +=
          """
           and exists(select 1 from unnest(array[
             t.note,
             (select c.name from categories c where c.user_id=t.user_id and c.id=t.category_id),
             (select p.name from categories c join categories p on p.user_id=c.user_id and p.id=c.parent_id
                where c.user_id=t.user_id and c.id=t.category_id),
             (select w.name from wallets w where w.user_id=t.user_id and w.id=t.wallet_id),
             (select w.name from wallets w where w.user_id=t.user_id and w.id=t.to_wallet_id)]) as fields(label)
             where position(nummivio_search_key(?) in nummivio_search_key(fields.label))>0)
          """;
      args.add(filters.search().strip());
    }
    if (filters.type() != null) {
      sql += " and type=?";
      args.add(filters.type());
    }
    if (filters.tagId() != null) {
      sql +=
          " and exists(select 1 from transaction_tags tt where tt.transaction_id=t.id and"
              + " tt.tag_id=?)";
      args.add(filters.tagId());
    }
    return db.query(sql + " order by t.date desc,t.sort_order asc nulls first,t.created_at desc,t.id",
        POSTING, args.toArray());
  }

  @Override
  public Optional<UUID> lockRequest(UUID owner, UUID key) {
    db.query(
        "select pg_advisory_xact_lock(hashtextextended(?,0))", rs -> {}, owner.toString() + key);
    List<UUID> old =
        db.queryForList(
            "select id from transactions where user_id=? and client_request_id=?",
            UUID.class,
            owner,
            key);
    return old.stream().findFirst();
  }

  @Override
  public UUID insert(UUID owner, Entry entry) {
    quotas.requireRoom(owner, Quotas.Kind.TRANSACTIONS);
    var id = UUID.randomUUID();
    db.update(
        """
        insert into transactions(id,user_id,type,amount,wallet_id,to_wallet_id,category_id,date,note,client_request_id)
        values(?,?,?,?,?,?,?,?,?,?)
        """,
        id,
        owner,
        entry.type(),
        entry.amount(),
        entry.walletId(),
        entry.toWalletId(),
        entry.categoryId(),
        entry.date(),
        entry.note(),
        entry.clientRequestId());
    addTags(id, entry.tagIds());
    return id;
  }

  @Override
  public void update(UUID owner, UUID id, Entry entry) {
    int updated =
        db.update(
            """
            update transactions set type=?,amount=?,wallet_id=?,to_wallet_id=?,category_id=?,note=?,
              sort_order=case when date=? then sort_order else null end,date=?
            where user_id=? and id=?
            """,
            entry.type(),
            entry.amount(),
            entry.walletId(),
            entry.toWalletId(),
            entry.categoryId(),
            entry.note(),
            entry.date(),
            entry.date(),
            owner,
            id);
    if (updated == 0) throw missing();
    db.update("delete from transaction_tags where transaction_id=?", id);
    addTags(id, entry.tagIds());
  }

  @Override
  public List<Posting> move(UUID owner, UUID id, Move move) {
    // The catalog lock already brackets insert, edit, restore and delete for this owner.
    JdbcCategoryTree.lockForChange(db, owner);
    if (db.queryForList("select id from users where id=? for key share", UUID.class, owner).isEmpty())
      throw missing();
    var date = dateOf(owner, id);
    if (!date.equals(dateOf(owner, move.anchorId())))
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Transactions must share a date");
    var filters = new Filters(date, date, null, null, null, null, null);
    var day = list(owner, filters);
    var ids = new ArrayList<>(day.stream().map(Posting::id).toList());
    int original = ids.indexOf(id);
    ids.remove(original);
    int destination = ids.indexOf(move.anchorId()) + (move.afterAnchor() ? 1 : 0);
    if (original == destination) return day;
    ids.add(destination, id);
    db.update(connection -> {
      var statement = connection.prepareStatement(
          """
          update transactions t set sort_order=p.rank
          from unnest(?) with ordinality p(id,rank)
          where t.id=p.id and t.user_id=? and t.date=? and t.sort_order is distinct from p.rank
          """);
      statement.setArray(1, connection.createArrayOf("uuid", ids.toArray()));
      statement.setObject(2, owner);
      statement.setObject(3, date);
      return statement;
    });
    return list(owner, filters);
  }

  private LocalDate dateOf(UUID owner, UUID id) {
    return db.queryForList("select date from transactions where user_id=? and id=?",
        LocalDate.class, owner, id).stream().findFirst().orElseThrow(JdbcLedger::missing);
  }

  private void addTags(UUID transactionId, List<UUID> tagIds) {
    for (UUID tagId : tagIds) {
      db.update(
          "insert into transaction_tags(transaction_id,tag_id) values(?,?)", transactionId, tagId);
    }
  }

  @Override
  public Posted lockPosted(UUID owner, UUID id) {
    JdbcCategoryTree.lockForValidation(db, owner);
    var result =
        db.query(
            """
            select type,amount,wallet_id,to_wallet_id,category_id,interest_for is not null or exists(
              select 1 from wallets w where w.user_id=t.user_id and w.type='SAVINGS'
                and w.id in (t.wallet_id,t.to_wallet_id)) as protected
            from transactions t where user_id=? and id=? for update
            """,
            (r, i) -> {
              if (r.getBoolean("protected")) throw new IllegalArgumentException("Deposit posting");
              return new Posted(
                    r.getString(1),
                    r.getLong(2),
                    r.getObject(3, UUID.class),
                    r.getObject(4, UUID.class),
                    r.getObject(5, UUID.class));
            },
            owner,
            id);
    if (result.isEmpty()) throw missing();
    return result.get(0);
  }

  @Override
  public void validateReferences(UUID owner, Entry entry, UUID retainedCategory, Posted original) {
    // Match restore lock ordering: catalog, then rows (including for transfers without a category).
    JdbcCategoryTree.lockForValidation(db, owner);
    validateWallets(owner, entry, original);
    if (entry.categoryId() != null) {
      var tree = JdbcCategoryTree.load(db, owner, entry.categoryId());
      if (!tree.accepts(
          entry.categoryId(), entry.type(), entry.categoryId().equals(retainedCategory)))
        throw new ResponseStatusException(
            HttpStatus.BAD_REQUEST, "Select an active leaf category of the same type");
    }
    for (UUID tag : entry.tagIds()) {
      if (db.queryForList("select id from tags where user_id=? and id=? for share", owner, tag)
          .isEmpty())
        throw new ResponseStatusException(
            HttpStatus.BAD_REQUEST, "Invalid wallet, category or tag");
    }
  }

  private void validateWallets(UUID owner, Entry entry, Posted original) {
    // Lock old AND new wallets before checking archived status. Removing an old archived wallet
    // would otherwise change its recorded balance even though the replacement wallet is active.
    Set<UUID> ids = new TreeSet<>();
    ids.add(entry.walletId());
    if (entry.toWalletId() != null) ids.add(entry.toWalletId());
    if (original != null) {
      ids.add(original.walletId());
      if (original.toWalletId() != null) ids.add(original.toWalletId());
    }
    List<Object> args = new ArrayList<>();
    args.add(owner);
    args.addAll(ids);
    List<Boolean> archived =
        db.query(
            "select archived from wallets where user_id=? and type<>'SAVINGS' and id in ("
                + String.join(",", Collections.nCopies(ids.size(), "?"))
                + ") order by id for share",
            (r, i) -> r.getBoolean(1),
            args.toArray());
    if (archived.size() != ids.size())
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid wallet");
    if (archived.contains(true) && (original == null || !original.sameBalanceFields(entry)))
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST,
          "An archived wallet requires keeping the original amount, type and wallets");
  }

  @Override
  public void delete(UUID owner, UUID id) {
    lockPosted(owner, id);
    if (db.update("delete from transactions where user_id=? and id=?", owner, id) == 0)
      throw missing();
  }
}
