package com.nummivio.infrastructure;

import com.nummivio.application.Reports;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Repository
class JdbcReports implements Reports {
  private static final String TOTALS =
      """
      coalesce(sum(amount) filter(where type='INCOME'),0) income,
      coalesce(sum(amount) filter(where type='EXPENSE'),0) expense
      """;
  private static final String PERIOD =
      """
      from transactions where user_id=? and date between ? and ? and type in ('INCOME','EXPENSE')
      """;
  private static final RowMapper<CategoryTotal> CATEGORY =
      (row, index) ->
          new CategoryTotal(row.getObject("category_id", UUID.class), row.getBigDecimal("amount"));

  private final JdbcTemplate db;

  JdbcReports(JdbcTemplate db) {
    this.db = db;
  }

  @Override
  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Summary summary(UUID owner, LocalDate from, LocalDate to) {
    if (from.isAfter(to)) throw new IllegalArgumentException("Invalid period");
    record Totals(BigDecimal income, BigDecimal expense) {}
    var totals =
        db.queryForObject(
            "select " + TOTALS + PERIOD,
            (row, index) -> new Totals(row.getBigDecimal("income"), row.getBigDecimal("expense")),
            owner,
            from,
            to);
    List<WalletTotal> wallets = byWallet(owner, from, to);
    BigDecimal balance =
        wallets.stream().map(WalletTotal::balance).reduce(BigDecimal.ZERO, BigDecimal::add);
    return new Summary(
        totals.income(),
        totals.expense(),
        totals.income().subtract(totals.expense()),
        byCategory(owner, from, to, "INCOME"),
        byCategory(owner, from, to, "EXPENSE"),
        byParentCategory(owner, from, to),
        byDay(owner, from, to),
        wallets,
        balance);
  }

  private List<CategoryTotal> byCategory(UUID owner, LocalDate from, LocalDate to, String type) {
    return db.query(
        "select category_id,sum(amount) amount "
            + PERIOD
            + " and type=? group by category_id order by amount desc",
        CATEGORY,
        owner,
        from,
        to,
        type);
  }

  // Each expense appears once in this alternative grouping, including historical parent postings.
  private List<CategoryTotal> byParentCategory(UUID owner, LocalDate from, LocalDate to) {
    return db.query(
        """
        with recursive families(id,root) as (
          select id,id from categories where user_id=? and parent_id is null
          union select c.id,f.root from categories c join families f on c.parent_id=f.id where c.user_id=?
        )
        select coalesce(f.root,t.category_id) as category_id,sum(t.amount) as amount
        from transactions t left join families f on t.category_id=f.id
        where t.user_id=? and t.type='EXPENSE' and t.date between ? and ?
        group by coalesce(f.root,t.category_id) order by amount desc,category_id
        """,
        CATEGORY,
        owner,
        owner,
        owner,
        from,
        to);
  }

  private List<DayTotal> byDay(UUID owner, LocalDate from, LocalDate to) {
    return db.query(
        "select date," + TOTALS + PERIOD + " group by date order by date",
        (row, index) ->
            new DayTotal(
                row.getObject("date", LocalDate.class),
                row.getBigDecimal("income"),
                row.getBigDecimal("expense")),
        owner,
        from,
        to);
  }

  // Balance includes entries through today in the owner's time zone. Only income and expenses are limited to the period.
  private List<WalletTotal> byWallet(UUID owner, LocalDate from, LocalDate to) {
    return db.query(
        """
        select w.id, w.opening_balance+coalesce(sum(case
                 when t.type='TRANSFER' and t.to_wallet_id=w.id then t.amount
                 when t.type in ('EXPENSE','TRANSFER') then -t.amount
                 else t.amount end)
               filter(where t.date <= (now() at time zone coalesce((select timezone from users where id=w.user_id),'Asia/Ho_Chi_Minh'))::date),0) balance,
               coalesce(sum(t.amount) filter(where t.type='INCOME' and t.date between ? and ?),0) income,
               coalesce(sum(t.amount) filter(where t.type='EXPENSE' and t.date between ? and ?),0) expense
        from wallets w left join transactions t
          on t.user_id=w.user_id and (w.id=t.wallet_id or w.id=t.to_wallet_id)
        where w.user_id=? group by w.id order by w.name,w.id
        """,
        (row, index) ->
            new WalletTotal(
                row.getObject("id", UUID.class),
                row.getBigDecimal("balance"),
                row.getBigDecimal("income"),
                row.getBigDecimal("expense")),
        from,
        to,
        from,
        to,
        owner);
  }
}
