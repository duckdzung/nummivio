package com.nummivio.delivery;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.nummivio.application.backup.BackupSnapshot;
import java.util.List;
import org.springframework.stereotype.Component;

@Component
class BackupReader {
  private final ObjectMapper json;

  BackupReader(ObjectMapper mapper) {
    json =
        mapper
            .copy()
            .enable(
                DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES,
                DeserializationFeature.FAIL_ON_MISSING_CREATOR_PROPERTIES)
            .disable(DeserializationFeature.ACCEPT_FLOAT_AS_INT);
  }

  BackupSnapshot read(JsonNode tree) {
    if (!(tree instanceof ObjectNode root)) throw new IllegalArgumentException("Invalid backup");
    addLegacyFields(root);
    try {
      return json.treeToValue(root, BackupSnapshot.class);
    } catch (JsonProcessingException ex) {
      throw new IllegalArgumentException("Invalid backup", ex);
    }
  }

  // These fields were absent from older v1 exports. All other fields remain required.
  private static void addLegacyFields(ObjectNode root) {
    if (!root.has("budgetPlans")) root.putArray("budgetPlans");
    if (!root.has("budgetPlanTerms")) root.putArray("budgetPlanTerms");
    for (var row : root.path("wallets")) {
      if (row instanceof ObjectNode wallet) {
        for (var field : List.of("bankName", "rateBps", "termMonths", "startDate", "maturityDate",
            "principal", "openRequestId", "closeRequestId", "closedDate", "actualInterest"))
          if (!wallet.has(field)) wallet.putNull(field);
      }
    }
    for (var row : root.path("categories")) {
      if (row instanceof ObjectNode category && !category.has("parentId"))
        category.putNull("parentId");
    }
    for (var row : root.path("transactions")) {
      if (row instanceof ObjectNode transaction) {
        if (!transaction.has("interestFor")) transaction.putNull("interestFor");
        var order = transaction.get("sortOrder");
        if (order == null) transaction.putNull("sortOrder");
        else if (!order.isNull() && (!order.isIntegralNumber() || !order.canConvertToInt()))
          throw new IllegalArgumentException("Invalid backup transaction order");
      }
    }
    for (var row : root.path("budgets")) {
      if (row instanceof ObjectNode budget) normalizeBudget(budget);
    }
  }

  private static void normalizeBudget(ObjectNode budget) {
    if (!budget.has("categoryIds")) budget.putNull("categoryIds");
    if (!budget.has("categoryId")) budget.putNull("categoryId");
    for (String field : List.of("name", "icon")) {
      if (!budget.has(field)) budget.putNull(field);
      else if (!budget.get(field).isNull() && !budget.get(field).isTextual())
        throw new IllegalArgumentException("Invalid budget metadata");
    }
  }
}
