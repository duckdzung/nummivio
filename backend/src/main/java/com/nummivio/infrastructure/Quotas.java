package com.nummivio.infrastructure;

import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

/**
 * Row limits per account, far above personal use, so one account cannot fill the database.
 * Concurrent requests may pass a limit by a few rows.
 */
@Component
public final class Quotas {
  public enum Kind {
    WALLETS(200, "ví", "select count(*) from wallets where user_id=?"),
    CATEGORIES(1000, "danh mục", "select count(*) from categories where user_id=?"),
    TAGS(1000, "nhãn", "select count(*) from tags where user_id=?"),
    TRANSACTIONS(50_000, "giao dịch", "select count(*) from transactions where user_id=?"),
    BUDGETS(5000, "ngân sách", "select count(*) from budgets where user_id=?"),
    BUDGET_PLANS(200, "ngân sách xuyên kỳ", "select count(*) from budget_plans where user_id=?"),
    BUDGET_PLAN_TERMS(5000, "thay đổi hạn mức", "select count(*) from budget_plan_terms where user_id=?"),
    GOALS(200, "mục tiêu", "select count(*) from goals where user_id=?"),
    CONTRIBUTIONS(10_000, "khoản góp",
        "select count(*) from contributions c join goals g on c.goal_id=g.id where g.user_id=?"),
    RECURRING(200, "lịch định kỳ", "select count(*) from recurring where user_id=?");

    public final int limit;
    final String label, count;

    Kind(int limit, String label, String count) {
      this.limit = limit;
      this.label = label;
      this.count = count;
    }
  }

  private final JdbcTemplate db;

  public Quotas(JdbcTemplate db) {
    this.db = db;
  }

  /** Call before inserting one row. */
  public void requireRoom(UUID owner, Kind kind) {
    Integer rows = db.queryForObject(kind.count, Integer.class, owner);
    check(kind, (rows == null ? 0 : rows) + 1);
  }

  public static void check(Kind kind, int rows) {
    if (rows > kind.limit)
      throw new ResponseStatusException(HttpStatus.CONFLICT,
          "Tài khoản đã đạt giới hạn " + kind.limit + " " + kind.label + ".");
  }
}
