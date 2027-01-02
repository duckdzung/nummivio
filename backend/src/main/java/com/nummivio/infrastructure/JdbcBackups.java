package com.nummivio.infrastructure;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nummivio.application.backup.BackupSnapshot;
import com.nummivio.application.backup.BackupSnapshot.Category;
import com.nummivio.application.backup.BackupSnapshot.Contribution;
import com.nummivio.application.backup.BackupSnapshot.Goal;
import com.nummivio.application.backup.BackupSnapshot.Plan;
import com.nummivio.application.backup.BackupSnapshot.PlanTerm;
import com.nummivio.application.backup.BackupSnapshot.Rule;
import com.nummivio.application.backup.BackupSnapshot.Tag;
import com.nummivio.application.backup.BackupSnapshot.Transaction;
import com.nummivio.application.backup.BackupSnapshot.TransactionTag;
import com.nummivio.application.backup.BackupSnapshot.Wallet;
import com.nummivio.application.port.BackupStore;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
class JdbcBackups implements BackupStore {
  private final JdbcTemplate db;
  private final ObjectMapper json;

  JdbcBackups(JdbcTemplate db, ObjectMapper mapper) {
    this.db = db;
    this.json =
        mapper
            .copy()
            .enable(
                DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES,
                DeserializationFeature.FAIL_ON_MISSING_CREATOR_PROPERTIES)
            .disable(DeserializationFeature.ACCEPT_FLOAT_AS_INT);
  }

  @Override
  public BackupSnapshot snapshot(UUID owner) {
    return new BackupSnapshot(
        1,
        rows(
            owner,
            """
            select id,name,type,opening_balance as "openingBalance",icon,archived,
                   bank_name as "bankName",rate_bps as "rateBps",term_months as "termMonths",
                   start_date as "startDate",maturity_date as "maturityDate",principal,
                   open_request_id as "openRequestId",close_request_id as "closeRequestId",
                   closed_date as "closedDate",actual_interest as "actualInterest"
            from wallets where user_id=?
            """,
            Wallet.class),
        rows(
            owner,
            """
            select id,name,type,icon,parent_id as "parentId",archived from categories where user_id=?
            """,
            Category.class),
        rows(owner, "select id,name from tags where user_id=?", Tag.class),
        rows(
            owner,
            """
            select id,type,amount,wallet_id as "walletId",to_wallet_id as "toWalletId",
                   category_id as "categoryId",date,note,client_request_id as "clientRequestId",
                   created_at as "createdAt",sort_order as "sortOrder",interest_for as "interestFor"
            from transactions where user_id=?
            """,
            Transaction.class),
        rows(
            owner,
            """
            select tt.transaction_id as "transactionId",tt.tag_id as "tagId"
            from transaction_tags tt join transactions t on tt.transaction_id=t.id
            join tags g on tt.tag_id=g.id and g.user_id=t.user_id where t.user_id=?
            """,
            TransactionTag.class),
        List.of(),
        rows(owner, "select id from budget_plans where user_id=?", Plan.class),
        rows(
            owner,
            """
            select t.id,t.plan_id as "planId",t.month,t.only_month as "onlyMonth",t.active,
                   t.amount as "limit",t.name,t.icon,
                   array(select c.category_id from budget_plan_categories c
                         where c.term_id=t.id and c.user_id=t.user_id order by c.category_id) as "categoryIds"
            from budget_plan_terms t where t.user_id=?
            """,
            PlanTerm.class),
        rows(
            owner,
            """
            select id,name,target_amount as "targetAmount",target_date as "targetDate",icon
            from goals where user_id=?
            """,
            Goal.class),
        rows(
            owner,
            """
            select c.id,c.goal_id as "goalId",c.amount,c.date
            from contributions c join goals g on c.goal_id=g.id where g.user_id=?
            """,
            Contribution.class),
        rows(
            owner,
            """
            select id,template,frequency,next_date as "nextDate",active,anchor_day as "anchorDay"
            from recurring where user_id=?
            """,
            Rule.class));
  }

  private <T> List<T> rows(UUID owner, String select, Class<T> type) {
    return db.query(
        "select row_to_json(x)::text from (" + select + ") x",
        (row, index) -> {
          try {
            return json.readValue(row.getString(1), type);
          } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Unable to export record", ex);
          }
        },
        owner);
  }

  @Override
  public void replace(UUID owner, BackupSnapshot snapshot) {
    checkQuotas(snapshot);
    lockAndClear(owner);
    insertCatalog(owner, snapshot);
    insertTransactions(owner, snapshot);
    insertPlans(owner, snapshot);
    insertGoals(owner, snapshot);
    insertRules(owner, snapshot.recurring());
  }

  private static void checkQuotas(BackupSnapshot snapshot) {
    Quotas.check(Quotas.Kind.WALLETS, snapshot.wallets().size());
    Quotas.check(Quotas.Kind.CATEGORIES, snapshot.categories().size());
    Quotas.check(Quotas.Kind.TAGS, snapshot.tags().size());
    Quotas.check(Quotas.Kind.TRANSACTIONS, snapshot.transactions().size());
    Quotas.check(Quotas.Kind.BUDGET_PLANS, snapshot.budgetPlans().size());
    Quotas.check(Quotas.Kind.BUDGET_PLAN_TERMS, snapshot.budgetPlanTerms().size());
    Quotas.check(Quotas.Kind.GOALS, snapshot.goals().size());
    Quotas.check(Quotas.Kind.CONTRIBUTIONS, snapshot.contributions().size());
    Quotas.check(Quotas.Kind.RECURRING, snapshot.recurring().size());
  }

  private void lockAndClear(UUID owner) {
    JdbcCategoryTree.lockForChange(db, owner);
    // Lock the account after its catalog so deletion cannot race the replacement.
    if (db.queryForList("select id from users where id=? for update", owner).isEmpty())
      throw new IllegalArgumentException("Invalid backup");
    for (String table :
        List.of(
            "recurring",
            "budget_plans",
            "goals",
            "transactions",
            "tags",
            "categories",
            "wallets")) {
      db.update("delete from " + table + " where user_id=?", owner);
    }
  }

  private void insertCatalog(UUID owner, BackupSnapshot snapshot) {
    for (var wallet : snapshot.wallets()) {
      db.update(
          "insert into wallets(id,user_id,name,type,opening_balance,icon,archived,"
                  + "bank_name,rate_bps,term_months,start_date,maturity_date,principal,"
                  + "open_request_id,close_request_id,closed_date,actual_interest)"
                  + " values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
          wallet.id(),
          owner,
          wallet.name(),
          wallet.type(),
          wallet.openingBalance(),
          wallet.icon(),
          wallet.archived(),
          wallet.bankName(),
          wallet.rateBps(),
          wallet.termMonths(),
          wallet.startDate(),
          wallet.maturityDate(),
          wallet.principal(),
          wallet.openRequestId(),
          wallet.closeRequestId(),
          wallet.closedDate(),
          wallet.actualInterest());
    }
    for (var category : snapshot.categories()) {
      db.update(
          "insert into categories(id,user_id,name,type,icon,archived) values(?,?,?,?,?,?)",
          category.id(),
          owner,
          category.name(),
          category.type(),
          category.icon(),
          category.archived());
    }
    // The file may list a child before its parent.
    for (var category : snapshot.categories()) {
      if (category.parentId() != null)
        db.update(
            "update categories set parent_id=? where id=? and user_id=?",
            category.parentId(),
            category.id(),
            owner);
    }
    for (var tag : snapshot.tags()) {
      db.update("insert into tags(id,user_id,name) values(?,?,?)", tag.id(), owner, tag.name());
    }
  }

  private void insertTransactions(UUID owner, BackupSnapshot snapshot) {
    for (var tx : snapshot.transactions()) {
      db.update(
          """
          insert into transactions(id,user_id,type,amount,wallet_id,to_wallet_id,category_id,date,note,
                                    client_request_id,created_at,sort_order,interest_for)
          values(?,?,?,?,?,?,?,?,?,?,?,?,?)
          """,
          tx.id(),
          owner,
          tx.type(),
          tx.amount(),
          tx.walletId(),
          tx.toWalletId(),
          tx.categoryId(),
          tx.date(),
          tx.note(),
          tx.clientRequestId(),
          OffsetDateTime.ofInstant(tx.createdAt(), ZoneOffset.UTC),
          tx.sortOrder(),
          tx.interestFor());
    }
    for (var link : snapshot.transactionTags()) {
      db.update(
          "insert into transaction_tags(transaction_id,tag_id) values(?,?)",
          link.transactionId(),
          link.tagId());
    }
  }

  private void insertPlans(UUID owner, BackupSnapshot snapshot) {
    for (var plan : snapshot.budgetPlans()) {
      db.update("insert into budget_plans(id,user_id) values(?,?)", plan.id(), owner);
    }
    for (var term : snapshot.budgetPlanTerms()) {
      db.update(
          """
          insert into budget_plan_terms(id,user_id,plan_id,month,only_month,active,amount,name,icon)
          values(?,?,?,?,?,?,?,?,?)
          """,
          term.id(),
          owner,
          term.planId(),
          term.month(),
          term.onlyMonth(),
          term.active(),
          term.limit(),
          term.name(),
          term.icon());
      for (UUID categoryId : term.categoryIds()) {
        db.update(
            "insert into budget_plan_categories(term_id,user_id,category_id) values(?,?,?)",
            term.id(),
            owner,
            categoryId);
      }
    }
  }

  private void insertGoals(UUID owner, BackupSnapshot snapshot) {
    for (var goal : snapshot.goals()) {
      db.update(
          "insert into goals(id,user_id,name,target_amount,target_date,icon) values(?,?,?,?,?,?)",
          goal.id(),
          owner,
          goal.name(),
          goal.targetAmount(),
          goal.targetDate(),
          goal.icon());
    }
    for (var contribution : snapshot.contributions()) {
      db.update(
          "insert into contributions(id,goal_id,amount,date) values(?,?,?,?)",
          contribution.id(),
          contribution.goalId(),
          contribution.amount(),
          contribution.date());
    }
  }

  private void insertRules(UUID owner, List<Rule> rules) {
    for (var rule : rules) {
      try {
        var template = json.writeValueAsString(rule.template());
        db.update(
            """
            insert into recurring(id,user_id,template,frequency,next_date,active,anchor_day)
            values(?,?,?::jsonb,?,?,?,?)
            """,
            rule.id(),
            owner,
            template,
            rule.frequency(),
            rule.nextDate(),
            rule.active(),
            rule.anchorDay());
      } catch (JsonProcessingException ex) {
        throw new IllegalArgumentException("Invalid backup", ex);
      }
    }
  }
}
