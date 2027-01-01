package com.nummivio.infrastructure;

import com.nummivio.application.Goals.Contribution;
import com.nummivio.application.Goals.Goal;
import com.nummivio.application.Goals.GoalDetails;
import com.nummivio.application.port.GoalStore;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

@Repository
class JdbcGoals implements GoalStore {
  private static final String GOALS =
      """
      select g.id, g.name, g.target_amount, g.target_date, g.icon,
             coalesce((select sum(amount) from contributions where goal_id=g.id),0) saved_amount
        from goals g where g.user_id=?
      """;
  private static final RowMapper<Goal> GOAL =
      (row, index) ->
          new Goal(
              row.getObject("id", UUID.class),
              row.getString("name"),
              row.getLong("target_amount"),
              row.getObject("target_date", LocalDate.class),
              row.getString("icon"),
              row.getBigDecimal("saved_amount"));

  private final JdbcTemplate db;
  private final Quotas quotas;

  JdbcGoals(JdbcTemplate db, Quotas quotas) {
    this.db = db;
    this.quotas = quotas;
  }

  @Override
  public List<Goal> list(UUID owner) {
    return db.query(GOALS + " order by target_date,id", GOAL, owner);
  }

  @Override
  public Optional<Goal> find(UUID owner, UUID goalId) {
    return db.query(GOALS + " and g.id=?", GOAL, owner, goalId).stream().findFirst();
  }

  @Override
  public void insert(UUID owner, UUID goalId, GoalDetails details) {
    quotas.requireRoom(owner, Quotas.Kind.GOALS);
    db.update(
        "insert into goals(id,user_id,name,target_amount,target_date,icon) values(?,?,?,?,?,?)",
        goalId,
        owner,
        details.name(),
        details.targetAmount(),
        details.targetDate(),
        details.icon());
  }

  @Override
  public void update(UUID owner, UUID goalId, GoalDetails details) {
    db.update(
        "update goals set name=?,target_amount=?,target_date=?,icon=? where id=? and user_id=?",
        details.name(),
        details.targetAmount(),
        details.targetDate(),
        details.icon(),
        goalId,
        owner);
  }

  @Override
  public boolean delete(UUID owner, UUID goalId) {
    return db.update("delete from goals where id=? and user_id=?", goalId, owner) == 1;
  }

  @Override
  public List<Contribution> contributions(UUID owner, UUID goalId) {
    return db.query(
        """
        select c.id,c.amount,c.date from contributions c join goals g on g.id=c.goal_id
        where g.user_id=? and g.id=? order by c.date desc,c.id
        """,
        (row, index) ->
            new Contribution(
                row.getObject("id", UUID.class),
                row.getLong("amount"),
                row.getObject("date", LocalDate.class)),
        owner,
        goalId);
  }

  @Override
  public void addContribution(UUID owner, UUID goalId, long amount, LocalDate date) {
    quotas.requireRoom(owner, Quotas.Kind.CONTRIBUTIONS);
    db.update(
        """
        insert into contributions(goal_id,amount,date)
        select id,?,? from goals where user_id=? and id=?
        """,
        amount,
        date,
        owner,
        goalId);
  }

  @Override
  public boolean deleteContribution(UUID owner, UUID goalId, UUID contributionId) {
    return db.update(
            """
            delete from contributions c using goals g
            where c.goal_id=g.id and g.user_id=? and g.id=? and c.id=?
            """,
            owner,
            goalId,
            contributionId)
        == 1;
  }
}
