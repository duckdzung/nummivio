package com.nummivio.delivery;

import static com.nummivio.delivery.RequestValues.ownerId;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nummivio.application.RecurringRules;
import com.nummivio.application.RecurringRules.Rule;
import com.nummivio.domain.Entry;
import com.nummivio.domain.Recurrence.Frequency;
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
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/recurring")
class RecurringApi {
  private final RecurringRules rules;
  private final ObjectMapper json;

  RecurringApi(RecurringRules rules, ObjectMapper json) {
    this.rules = rules;
    this.json = json;
  }

  @GetMapping
  List<Rule> list(Principal principal) {
    return rules.list(ownerId(principal));
  }

  @PostMapping
  Rule create(Principal principal, @RequestBody Map<String, Object> body) {
    return rules.create(ownerId(principal), change(body));
  }

  @PatchMapping("/{id}")
  Rule update(Principal principal, @PathVariable UUID id, @RequestBody Map<String, Object> body) {
    return rules.update(ownerId(principal), id, change(body));
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void delete(Principal principal, @PathVariable UUID id) {
    rules.delete(ownerId(principal), id);
  }

  private RecurringRules.Change change(Map<String, Object> body) {
    if (body.containsKey("active") && !(body.get("active") instanceof Boolean))
      throw new IllegalArgumentException("Invalid active flag");
    var transaction = json.convertValue(body.get("transaction"), Entry.class);
    if (body.containsKey("transaction") && transaction == null)
      throw new IllegalArgumentException("Invalid transaction");
    return new RecurringRules.Change(
        transaction,
        body.containsKey("frequency")
            ? Frequency.valueOf(String.valueOf(body.get("frequency")))
            : null,
        body.containsKey("nextDate") ? RequestValues.date(body.get("nextDate")) : null,
        (Boolean) body.get("active"));
  }
}
