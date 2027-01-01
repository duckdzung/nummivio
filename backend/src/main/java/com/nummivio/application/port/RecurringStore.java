package com.nummivio.application.port;

import com.nummivio.application.RecurringRules.Rule;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface RecurringStore {
  record Candidate(UUID id, UUID owner, String version) {}

  record DueRule(Rule rule, int anchorDay) {}

  List<Rule> list(UUID owner);

  void lockCatalog(UUID owner);

  Optional<Rule> lockRule(UUID owner, UUID id);

  void insert(UUID owner, Rule rule);

  void update(UUID owner, Rule rule);

  boolean delete(UUID owner, UUID id);

  List<Candidate> dueCandidates();

  Optional<DueRule> lockIfDue(Candidate candidate);

  void advance(Candidate candidate, LocalDate nextDate);

  void pauseIfUnchanged(Candidate candidate);
}
