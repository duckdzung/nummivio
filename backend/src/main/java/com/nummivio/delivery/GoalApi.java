package com.nummivio.delivery;

import static com.nummivio.delivery.RequestValues.date;
import static com.nummivio.delivery.RequestValues.ownerId;
import static com.nummivio.delivery.RequestValues.positiveAmount;

import com.nummivio.application.Goals;
import com.nummivio.application.Goals.Contribution;
import com.nummivio.application.Goals.Goal;
import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/goals")
class GoalApi {
  private final Goals goals;

  GoalApi(Goals goals) {
    this.goals = goals;
  }

  @GetMapping
  List<Goal> list(Principal principal) {
    return goals.list(ownerId(principal));
  }

  @PostMapping
  Goal create(Principal principal, @RequestBody Map<String, Object> body) {
    var details =
        new Goals.GoalDetails(
            Objects.toString(body.get("name"), ""),
            positiveAmount(body.get("targetAmount")),
            date(body.get("targetDate")),
            icon(body));
    return goals.create(ownerId(principal), details);
  }

  @PatchMapping("/{goalId}")
  Goal update(
      Principal principal, @PathVariable UUID goalId, @RequestBody Map<String, Object> body) {
    var change =
        new Goals.Change(
            body.containsKey("name") ? Objects.toString(body.get("name"), "") : null,
            body.containsKey("targetAmount") ? positiveAmount(body.get("targetAmount")) : null,
            body.containsKey("targetDate") ? date(body.get("targetDate")) : null,
            body.containsKey("icon") ? icon(body) : null);
    return goals.update(ownerId(principal), goalId, change);
  }

  private static String icon(Map<String, Object> body) {
    return Objects.toString(body.get("icon"), "🎯");
  }

  @DeleteMapping("/{goalId}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void delete(Principal principal, @PathVariable UUID goalId) {
    goals.delete(ownerId(principal), goalId);
  }

  @GetMapping("/{goalId}/contributions")
  List<Contribution> contributions(Principal principal, @PathVariable UUID goalId) {
    return goals.contributions(ownerId(principal), goalId);
  }

  @PostMapping("/{goalId}/contributions")
  Goal addContribution(
      Principal principal, @PathVariable UUID goalId, @RequestBody Map<String, Object> body) {
    return goals.addContribution(
        ownerId(principal), goalId, positiveAmount(body.get("amount")), date(body.get("date")));
  }

  @DeleteMapping("/{goalId}/contributions/{contributionId}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void deleteContribution(
      Principal principal, @PathVariable UUID goalId, @PathVariable UUID contributionId) {
    goals.deleteContribution(ownerId(principal), goalId, contributionId);
  }
}
