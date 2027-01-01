package com.nummivio.delivery;

import static com.nummivio.delivery.RequestValues.ownerId;
import static com.nummivio.delivery.RequestValues.positiveAmount;

import com.nummivio.application.BudgetPlans;
import com.nummivio.application.BudgetPlans.Apply;
import com.nummivio.application.BudgetPlans.MonthlyPlan;
import com.nummivio.domain.BudgetIdentity;
import com.nummivio.domain.BudgetScope;
import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/budget-plans")
class BudgetPlanApi {
  private final BudgetPlans plans;

  BudgetPlanApi(BudgetPlans plans) {
    this.plans = plans;
  }

  @GetMapping
  List<MonthlyPlan> list(Principal principal, @RequestParam String month) {
    return plans.list(ownerId(principal), RequestValues.month(month));
  }

  @PostMapping
  MonthlyPlan create(Principal principal, @RequestBody Map<String, Object> body) {
    var month = RequestValues.month(String.valueOf(body.get("month")));
    var scope = requestedScope(body);
    if (scope == null) throw new IllegalArgumentException("Missing categories");
    var identity =
        new BudgetIdentity(
            BudgetIdentity.supplied(body.get("name")), BudgetIdentity.supplied(body.get("icon")));
    return plans.create(
        ownerId(principal), month, positiveAmount(body.get("limit")), identity, scope);
  }

  @PatchMapping("/{id}/periods/{month}")
  MonthlyPlan update(
      Principal principal,
      @PathVariable UUID id,
      @PathVariable String month,
      @RequestBody Map<String, Object> body) {
    var change =
        new BudgetPlans.Change(
            body.containsKey("apply") ? Apply.valueOf(String.valueOf(body.get("apply"))) : null,
            body.containsKey("limit") ? positiveAmount(body.get("limit")) : null,
            body.containsKey("name") ? BudgetIdentity.supplied(body.get("name")) : null,
            body.containsKey("icon") ? BudgetIdentity.supplied(body.get("icon")) : null,
            requestedScope(body));
    return plans.update(ownerId(principal), id, RequestValues.month(month), change);
  }

  @DeleteMapping("/{id}/periods/{month}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void stop(
      Principal principal,
      @PathVariable UUID id,
      @PathVariable String month,
      @RequestParam String apply) {
    plans.stop(ownerId(principal), id, RequestValues.month(month), Apply.valueOf(apply));
  }

  private static BudgetScope requestedScope(Map<String, Object> body) {
    Object selected = body.get("categoryIds");
    Object legacy = body.get("categoryId");
    if (selected == null && legacy == null) return null;
    List<UUID> categoryIds = null;
    if (selected != null) {
      if (!(selected instanceof List<?> ids))
        throw new IllegalArgumentException("Invalid categories");
      categoryIds = ids.stream().map(BudgetPlanApi::categoryId).toList();
    }
    return BudgetScope.of(legacy == null ? null : categoryId(legacy), categoryIds);
  }

  private static UUID categoryId(Object value) {
    try {
      return UUID.fromString(String.valueOf(value));
    } catch (IllegalArgumentException ex) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid identifier", ex);
    }
  }
}
