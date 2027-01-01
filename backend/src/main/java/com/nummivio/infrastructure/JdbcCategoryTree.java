package com.nummivio.infrastructure;

import com.nummivio.domain.CategoryTree;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;

/** Catalog writers take the same per-owner lock that posting/template validation reads. */
public final class JdbcCategoryTree {
  private JdbcCategoryTree() {}

  public static void lockForChange(JdbcTemplate db, UUID owner) {
    db.query("select pg_advisory_xact_lock(hashtextextended(?,1))", rs -> {}, owner.toString());
  }

  public static void lockForValidation(JdbcTemplate db, UUID owner) {
    db.query(
        "select pg_advisory_xact_lock_shared(hashtextextended(?,1))", rs -> {}, owner.toString());
  }

  public static CategoryTree load(JdbcTemplate db, UUID owner, UUID focus) {
    String sql = "select id,type,parent_id,archived from categories where user_id=?";
    // A posting needs only the selected category, its parent, and children (including archived).
    Object[] args = {owner};
    if (focus != null) {
      sql +=
          " and (id=? or parent_id=? or id=(select parent_id from categories where user_id=? and"
              + " id=?))";
      args = new Object[] {owner, focus, focus, owner, focus};
    }
    return new CategoryTree(
        db.query(
            sql,
            (r, i) ->
                new CategoryTree.Node(
                    r.getObject(1, UUID.class),
                    r.getString(2),
                    r.getObject(3, UUID.class),
                    r.getBoolean(4)),
            args));
  }

  static boolean hasActiveRule(JdbcTemplate db, UUID owner, UUID category) {
    return Boolean.TRUE.equals(
        db.queryForObject(
            "select exists(select 1 from recurring where user_id=? and active and"
                + " template->>'categoryId'=?)",
            Boolean.class,
            owner,
            category.toString()));
  }
}
