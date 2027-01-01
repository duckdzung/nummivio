package com.nummivio.application.port;

import com.nummivio.application.Goals.Contribution;
import com.nummivio.application.Goals.Goal;
import com.nummivio.application.Goals.GoalDetails;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface GoalStore {
  List<Goal> list(UUID owner);

  Optional<Goal> find(UUID owner, UUID goalId);

  void insert(UUID owner, UUID goalId, GoalDetails details);

  void update(UUID owner, UUID goalId, GoalDetails details);

  boolean delete(UUID owner, UUID goalId);

  List<Contribution> contributions(UUID owner, UUID goalId);

  void addContribution(UUID owner, UUID goalId, long amount, LocalDate date);

  boolean deleteContribution(UUID owner, UUID goalId, UUID contributionId);
}
