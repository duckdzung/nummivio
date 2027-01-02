package com.nummivio.infrastructure;

import com.nummivio.application.Catalog.Category;
import com.nummivio.application.Catalog.WalletView;
import com.nummivio.application.Savings;
import com.nummivio.application.port.LedgerStore;
import com.nummivio.domain.Entry;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Repository
@Transactional
public class JdbcSavings implements Savings {
  private final JdbcTemplate db;
  private final JdbcCatalog catalog;
  private final LedgerStore ledger;
  private final Quotas quotas;

  public JdbcSavings(JdbcTemplate db, JdbcCatalog catalog, LedgerStore ledger, Quotas quotas) {
    this.db = db;
    this.catalog = catalog;
    this.ledger = ledger;
    this.quotas = quotas;
  }

  @Override
  public WalletView open(UUID owner, Open command) {
    // Serialize with posting, restore and settlement before checking funds or retry keys.
    JdbcCategoryTree.lockForChange(db, owner);
    if (!closed(owner, command.clientRequestId()).isEmpty())
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Deposit already processed");
    var previous = opened(owner, command.clientRequestId());
    if (previous != null) return catalog.wallet(owner, previous);
    checkDate(owner, command.startDate());
    if (!command.existing()) {
      var source = ordinary(owner, command.sourceWalletId());
      if (source.balance().compareTo(BigDecimal.valueOf(command.principal())) < 0)
        throw new ResponseStatusException(HttpStatus.CONFLICT, "Insufficient wallet balance");
    }
    var id = createTerm(owner, command, null);
    return catalog.wallet(owner, id);
  }

  private UUID opened(UUID owner, UUID key) {
    return db.queryForList("select id from wallets where user_id=? and open_request_id=?",
        UUID.class, owner, key).stream().findFirst().orElse(null);
  }

  private java.util.Optional<UUID> closed(UUID owner, UUID key) {
    return db.queryForList("select id from wallets where user_id=? and close_request_id=?",
        UUID.class, owner, key).stream().findFirst();
  }

  private WalletView ordinary(UUID owner, UUID id) {
    var wallet = catalog.wallet(owner, id);
    if (wallet.archived() || "SAVINGS".equals(wallet.type()))
      throw new IllegalArgumentException("Invalid wallet");
    return wallet;
  }

  private void checkDate(UUID owner, LocalDate date) {
    var today = db.queryForObject("select (now() at time zone timezone)::date from users where id=?",
        LocalDate.class, owner);
    if (date.isAfter(today)) throw new IllegalArgumentException("Invalid date");
  }

  private UUID createTerm(UUID owner, Open term, Long renewedPrincipal) {
    quotas.requireRoom(owner, Quotas.Kind.WALLETS);
    var id = UUID.randomUUID();
    db.update("""
        insert into wallets(id,user_id,name,type,icon,opening_balance,bank_name,rate_bps,
          term_months,start_date,maturity_date,principal,open_request_id)
        values(?,?,?,'SAVINGS','savings',?,?,?,?,?,?,?,?)
        """, id, owner, term.name(), term.existing() ? term.principal() : 0L,
        term.bankName(), term.rateBps(), term.termMonths(), term.startDate(),
        term.startDate().plusMonths(term.termMonths()), term.principal(), term.clientRequestId());
    if (!term.existing())
      transfer(owner, term.sourceWalletId(), id,
          renewedPrincipal == null ? term.principal() : renewedPrincipal, term.startDate(),
          renewedPrincipal == null ? "Gửi tiết kiệm" : "Tái tục tiết kiệm");
    return id;
  }

  private void transfer(UUID owner, UUID from, UUID to, long amount, LocalDate date, String note) {
    ledger.insert(owner, new Entry("TRANSFER", amount, from, to, null, date, note, null, null));
  }

  @Override
  public WalletView close(UUID owner, UUID id, Close command) {
    JdbcCategoryTree.lockForChange(db, owner);
    var term = catalog.wallet(owner, id);
    if (!"SAVINGS".equals(term.type())) throw new IllegalArgumentException("Invalid deposit");
    var previous = opened(owner, command.clientRequestId());
    var closed = closed(owner, command.clientRequestId());
    if (id.equals(closed.orElse(null))) return previous == null ? term : catalog.wallet(owner, previous);
    if (term.archived() || !closed.isEmpty() || previous != null)
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Deposit already processed");
    checkDate(owner, command.date());
    if (command.date().isBefore(term.startDate())) throw new IllegalArgumentException("Invalid date");
    var destination = command.destinationWalletId();
    if (destination != null) ordinary(owner, destination);
    UUID result = id;
    if (command.action() == Action.SETTLE) {
      transfer(owner, id, destination, term.principal(), command.date(), "Tất toán tiết kiệm");
    } else {
      if (!command.date().equals(term.maturityDate())) throw new IllegalArgumentException("Invalid date");
      long principal = term.principal();
      if (command.action() == Action.RENEW_ALL) principal += command.actualInterest();
      var next = new Open(command.clientRequestId(), term.name(), term.bankName(), principal,
          command.rateBps(), command.termMonths(), command.date(), false, id);
      result = createTerm(owner, next, term.principal());
      if (destination == null) destination = result;
    }
    if (command.actualInterest() > 0) {
      var income = ledger.insert(owner, new Entry("INCOME", command.actualInterest(), destination,
          null, interestCategory(owner), command.date(), "Lãi tiết kiệm: " + term.name(), null, null));
      db.update("update transactions set interest_for=? where user_id=? and id=?", id, owner, income);
    }
    db.update("""
        update wallets set archived=true,closed_date=?,actual_interest=?,close_request_id=?
        where user_id=? and id=?
        """, command.date(), command.actualInterest(), command.clientRequestId(), owner, id);
    return catalog.wallet(owner, result);
  }

  private UUID interestCategory(UUID owner) {
    var tree = JdbcCategoryTree.load(db, owner, null);
    return catalog.categories(owner).stream()
        .filter(c -> c.name().equals("Lãi tiết kiệm") && tree.accepts(c.id(), "INCOME", false))
        .findFirst().orElseGet(() -> catalog.saveCategory(owner, null,
            new Category("Lãi tiết kiệm", "INCOME", "savings", null, false, false))).id();
  }
}
