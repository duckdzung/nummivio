package com.nummivio.infrastructure;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nummivio.application.RecurringRules.Rule;
import com.nummivio.application.port.RecurringStore;
import com.nummivio.domain.Entry;
import com.nummivio.domain.Recurrence.Frequency;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
class JdbcRecurring implements RecurringStore {
  private static final String RULES =
      """
      select id,template::text,frequency,next_date,active from recurring where user_id=?
      """;
  private static final String DUE =
      """
      from recurring r join users u on r.user_id=u.id
      where r.active and r.next_date <= (now() at time zone u.timezone)::date
      """;
  private static final int BATCH_SIZE = 128;

  private final JdbcTemplate db;
  private final ObjectMapper json;
  private final Quotas quotas;

  JdbcRecurring(JdbcTemplate db, ObjectMapper json, Quotas quotas) {
    this.db = db;
    this.json = json;
    this.quotas = quotas;
  }

  private Rule readRule(ResultSet row, int index) throws SQLException {
    try {
      var template = json.readValue(row.getString("template"), Entry.class);
      return new Rule(
          row.getObject("id", UUID.class),
          template,
          Frequency.valueOf(row.getString("frequency")),
          row.getObject("next_date", LocalDate.class),
          row.getBoolean("active"));
    } catch (JsonProcessingException ex) {
      throw new IllegalArgumentException("Invalid template", ex);
    }
  }

  private String encode(Entry template) {
    try {
      return json.writeValueAsString(template);
    } catch (JsonProcessingException ex) {
      throw new IllegalArgumentException("Invalid template", ex);
    }
  }

  @Override
  public List<Rule> list(UUID owner) {
    return db.query(RULES + " order by next_date,id", this::readRule, owner);
  }

  @Override
  public void lockCatalog(UUID owner) {
    JdbcCategoryTree.lockForValidation(db, owner);
  }

  @Override
  public Optional<Rule> lockRule(UUID owner, UUID id) {
    return db.query(RULES + " and id=? for update", this::readRule, owner, id).stream().findFirst();
  }

  @Override
  public void insert(UUID owner, Rule rule) {
    quotas.requireRoom(owner, Quotas.Kind.RECURRING);
    db.update(
        """
        insert into recurring(id,user_id,template,frequency,next_date,active,anchor_day)
        values(?,?,?::jsonb,?,?,?,?)
        """,
        rule.id(),
        owner,
        encode(rule.transaction()),
        rule.frequency().name(),
        rule.nextDate(),
        rule.active(),
        rule.nextDate().getDayOfMonth());
  }

  @Override
  public void update(UUID owner, Rule rule) {
    db.update(
        """
        update recurring set template=?::jsonb,frequency=?,next_date=?,active=?,
          anchor_day=case when next_date<>? then ? else anchor_day end
        where id=? and user_id=?
        """,
        encode(rule.transaction()),
        rule.frequency().name(),
        rule.nextDate(),
        rule.active(),
        rule.nextDate(),
        rule.nextDate().getDayOfMonth(),
        rule.id(),
        owner);
  }

  @Override
  public boolean delete(UUID owner, UUID id) {
    return db.update("delete from recurring where id=? and user_id=?", id, owner) == 1;
  }

  @Override
  public List<Candidate> dueCandidates() {
    // Interleave owners so a single backlog cannot fill the whole batch.
    return db.query(
        """
        select id,user_id,version from (
          select r.id,r.user_id,r.xmin::text as version,r.next_date,
                 row_number() over(partition by r.user_id order by r.next_date,r.id) as turn
        """
            + DUE
            + ") d order by turn,next_date,id limit ?",
        (row, index) ->
            new Candidate(
                row.getObject("id", UUID.class),
                row.getObject("user_id", UUID.class),
                row.getString("version")),
        BATCH_SIZE);
  }

  @Override
  public Optional<DueRule> lockIfDue(Candidate candidate) {
    return db
        .query(
            """
            select r.id,r.template::text,r.frequency,r.next_date,r.active,r.anchor_day
            """
                + DUE
                + " and r.user_id=? and r.id=? and r.xmin::text=? for update of r skip locked",
            (row, index) -> new DueRule(readRule(row, index), row.getInt("anchor_day")),
            candidate.owner(),
            candidate.id(),
            candidate.version())
        .stream()
        .findFirst();
  }

  @Override
  public void advance(Candidate candidate, LocalDate nextDate) {
    db.update(
        "update recurring set next_date=? where user_id=? and id=?",
        nextDate,
        candidate.owner(),
        candidate.id());
  }

  @Override
  public void pauseIfUnchanged(Candidate candidate) {
    db.update(
        "update recurring set active=false where user_id=? and id=? and active and xmin::text=?",
        candidate.owner(),
        candidate.id(),
        candidate.version());
  }
}
