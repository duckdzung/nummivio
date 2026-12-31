package com.nummivio.features;
import java.security.Principal;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController @RequestMapping("/api/v1/budget-plans")
class BudgetPlanApi {
  private final BudgetPlans plans;
  BudgetPlanApi(BudgetPlans plans){this.plans=plans;}
  @GetMapping Object list(Principal p,@RequestParam String month){return plans.list(Planning.u(p),month);}
  @PostMapping Object create(Principal p,@RequestBody Map<String,Object>b){return plans.create(Planning.u(p),b);}
  @PostMapping("/from-budget/{id}") Object promote(Principal p,@PathVariable UUID id,@RequestBody Map<String,Object>b){return plans.promote(Planning.u(p),id,b);}
  @PatchMapping("/{id}/periods/{month}") Object update(Principal p,@PathVariable UUID id,@PathVariable String month,@RequestBody Map<String,Object>b){return plans.update(Planning.u(p),id,month,b);}
  @DeleteMapping("/{id}/periods/{month}") @ResponseStatus(HttpStatus.NO_CONTENT)
  void stop(Principal p,@PathVariable UUID id,@PathVariable String month,@RequestParam String apply){plans.stop(Planning.u(p),id,month,apply);}
}
