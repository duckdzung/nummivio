package com.nummivio.mcp;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Only these named business operations are reachable over MCP. */
final class McpOperations {
  private static final Map<String, Object> STRING = Map.of("type", "string");
  private static final Map<String, Object> UUID = Map.of("type", "string", "format", "uuid");
  private static final Map<String, Object> DATE = Map.of("type", "string", "format", "date");
  private static final Map<String, Object> MONTH = Map.of("type", "string", "pattern", "^[0-9]{4}-[0-9]{2}$");
  private static final Map<String, Object> MONEY = Map.of("type", "integer", "description", "Integer amount in VND");
  private static final Map<String, Object> BOOLEAN = Map.of("type", "boolean");
  private static final Map<String, Object> UUIDS = Map.of("type", "array", "items", UUID);
  private static final Map<String, Object> WALLET_TYPE = choices("CASH", "BANK", "E_WALLET", "OTHER");
  private static final Map<String, Object> RATE_BPS =
      Map.of("type", "integer", "description", "Annual savings rate in basis points, e.g. 470 = 4.7%/year");
  private static final Map<String, Object> TERM_MONTHS =
      Map.of("type", "integer", "description", "Deposit term in months, 1 to 120");
  private static final Map<String, Object> CATEGORY_TYPE = choices("EXPENSE", "INCOME");
  static final Map<String, Object> APPLY = choices("MONTH", "FUTURE");
  static final Map<String, Object> ENTRY_TYPE = choices("EXPENSE", "INCOME", "TRANSFER", "ADJUSTMENT");

  private static final Map<String, Object> ENTRY_FIELDS = Map.of(
      "type", ENTRY_TYPE, "amount", MONEY, "walletId", UUID, "date", DATE,
      "categoryId", nullable(UUID), "toWalletId", nullable(UUID), "note", nullable(STRING), "tagIds", UUIDS);
  private static final Map<String, Object> CREATE_ENTRY_FIELDS = plus(ENTRY_FIELDS, "clientRequestId", UUID);
  private static final String[] REQUIRED_ENTRY = {"type", "amount", "walletId", "date"};
  private static final Map<String, Object> RECURRING = Map.of(
      "transaction", body(ENTRY_FIELDS, REQUIRED_ENTRY), "frequency", choices("WEEKLY", "MONTHLY", "YEARLY"),
      "nextDate", DATE, "active", BOOLEAN);
  private static final Map<String, Object> GOAL = Map.of(
      "name", STRING, "targetAmount", MONEY, "targetDate", nullable(DATE), "icon", nullable(STRING));
  private static final Map<String, Object> PLAN = Map.of(
      "limit", MONEY, "name", STRING, "icon", STRING, "categoryIds", UUIDS);

  record Operation(String method, String path, String name, String description,
                   Map<String, Object> body, String appAction) {
    boolean readOnly() { return method.equals("GET"); }
    boolean destructive() { return !readOnly() && !method.equals("POST") || "restore_backup".equals(name) || "close_savings".equals(name); }
  }

  static final List<Operation> TOOLS = List.of(
      get("/me", "get_profile", "Read your Nummivio account profile."),
      write("PATCH", "/me", "update_profile", "Update your display name, locale, or time zone.",
          body(Map.of("displayName", STRING, "locale", STRING, "timezone", STRING))),
      handoff("DELETE", "/me", "delete_account", "Open Nummivio to confirm permanent account deletion.",
          "Open Settings in Nummivio to confirm account deletion."),
      get("/wallets", "list_wallets", "List wallets and their balances in VND."),
      write("POST", "/wallets", "create_wallet", "Create an ordinary wallet with an optional opening balance.",
          body(Map.of("name", STRING, "type", WALLET_TYPE, "openingBalance", MONEY, "icon", STRING), "name", "type")),
      write("PATCH", "/wallets/{id}", "update_wallet", "Rename, reclassify, or archive an ordinary wallet.",
          body(Map.of("name", STRING, "type", WALLET_TYPE, "icon", STRING, "archived", BOOLEAN))),
      write("POST", "/savings", "open_savings", "Record a deposit from sourceWalletId, or set existing=true without a source for untracked funds. Reuse clientRequestId on retry.",
          body(Map.of("name", STRING, "bankName", STRING, "principal", MONEY, "rateBps", RATE_BPS,
              "termMonths", TERM_MONTHS, "startDate", DATE, "existing", BOOLEAN,
              "sourceWalletId", nullable(UUID), "clientRequestId", UUID),
              "name", "bankName", "principal", "rateBps", "termMonths", "startDate", "existing", "clientRequestId")),
      write("POST", "/savings/{id}/close", "close_savings", "Record confirmed interest and settle to destinationWalletId. Renewal requires maturity date and new terms; omit destination only for RENEW_ALL. Reuse clientRequestId on retry.",
          body(Map.of("action", choices("SETTLE", "RENEW_PRINCIPAL", "RENEW_ALL"), "date", DATE,
              "actualInterest", MONEY, "destinationWalletId", nullable(UUID), "rateBps", RATE_BPS,
              "termMonths", TERM_MONTHS, "clientRequestId", UUID), "action", "date", "actualInterest", "clientRequestId")),
      get("/categories", "list_categories", "List income and expense categories, including groups."),
      write("POST", "/categories", "create_category", "Create an income or expense category.",
          body(Map.of("name", STRING, "type", CATEGORY_TYPE, "icon", STRING, "parentId", nullable(UUID)), "name", "type")),
      write("PATCH", "/categories/{id}", "update_category", "Edit a category. A null parentId moves it to the root.",
          body(Map.of("name", STRING, "type", CATEGORY_TYPE, "icon", STRING, "parentId", nullable(UUID), "archived", BOOLEAN))),
      get("/tags", "list_tags", "List transaction tags."),
      write("POST", "/tags", "create_tag", "Create a transaction tag.", body(Map.of("name", STRING), "name")),
      write("DELETE", "/tags/{id}", "delete_tag", "Delete a tag and remove it from transactions.", null),
       get("/transactions", "list_transactions", "List transactions by descending date, in ledger order within each day. Use a date range or other filters to narrow the result."),
      get("/transactions/{id}", "get_transaction", "Read one transaction by ID."),
      write("POST", "/transactions", "create_transaction",
          "Record income, expense, transfer, or adjustment. Reuse the same clientRequestId when retrying.",
          body(CREATE_ENTRY_FIELDS, "type", "amount", "walletId", "date", "clientRequestId")),
       write("PATCH", "/transactions/{id}", "update_transaction", "Replace a transaction's editable fields.",
           body(ENTRY_FIELDS, REQUIRED_ENTRY)),
       write("PATCH", "/transactions/{id}/position", "move_transaction",
           "Move a transaction immediately before or after another transaction on the same date. Returns the transactions for that day in ledger order.",
           body(Map.of("anchorId", UUID, "placement", choices("BEFORE", "AFTER")), "anchorId", "placement")),
      write("DELETE", "/transactions/{id}", "delete_transaction", "Delete a transaction and recalculate affected balances.", null),
      get("/recurring", "list_recurring", "List recurring transaction rules."),
      write("POST", "/recurring", "create_recurring", "Schedule a recurring transaction.",
          body(RECURRING, "transaction", "frequency", "nextDate")),
      write("PATCH", "/recurring/{id}", "update_recurring", "Change or pause a recurring transaction rule.", body(RECURRING)),
      write("DELETE", "/recurring/{id}", "delete_recurring", "Delete a recurring rule; posted transactions are preserved.", null),
      get("/goals", "list_goals", "List savings goals and their progress."),
      write("POST", "/goals", "create_goal", "Create a savings goal.", body(GOAL, "name", "targetAmount")),
      write("PATCH", "/goals/{goalId}", "update_goal", "Edit a savings goal.", body(GOAL)),
      write("DELETE", "/goals/{goalId}", "delete_goal", "Delete a savings goal and its contributions.", null),
      get("/goals/{goalId}/contributions", "list_contributions", "List contributions to a savings goal."),
      write("POST", "/goals/{goalId}/contributions", "add_contribution", "Record a contribution without posting a ledger movement.",
          body(Map.of("amount", MONEY, "date", DATE), "amount", "date")),
      write("DELETE", "/goals/{goalId}/contributions/{contributionId}", "delete_contribution", "Delete a contribution from a savings goal.", null),
      get("/budget-plans", "list_budget_plans", "List monthly plans for the selected month (YYYY-MM)."),
      write("POST", "/budget-plans", "create_budget_plan", "Create a recurring monthly limit from the given month.",
          body(plus(PLAN, "month", MONTH), "month", "limit", "categoryIds")),
      write("PATCH", "/budget-plans/{id}/periods/{month}", "update_budget_period", "Apply a monthly plan change to this month or from this month.",
          body(plus(PLAN, "apply", APPLY), "apply")),
      write("DELETE", "/budget-plans/{id}/periods/{month}", "stop_budget_period", "Skip this month or end the plan from this month.", null),
      get("/reports/summary", "get_summary", "Summarize income and expenses over an inclusive date range. Excludes transfers and adjustments."),
      handoff("GET", "/backup", "export_backup", "Open Nummivio to download a complete backup.",
          "Open Settings in Nummivio and export the backup there."),
      handoff("POST", "/backup/restore", "restore_backup", "Open Nummivio to preview and confirm replacing financial records.",
          "Open Settings in Nummivio to select a backup, preview it, and confirm the restore."),
      get("/app-updates/android", "get_android_update", "Check the Android release manifest."),
      handoff("GET", "/app-updates/android/{versionCode}/apk", "download_android_update", "Open the Android app to download the update.",
          "Open Nummivio on Android and check for updates in Settings."));

  static Map<String, Object> argumentType(Class<?> type, String name) {
    if (type == java.util.UUID.class) return UUID;
    if (type == java.time.LocalDate.class) return DATE;
    if (type == long.class) return Map.of("type", "integer", "minimum", 1);
    if (type != String.class) throw new IllegalStateException("Unsupported MCP parameter: " + type);
    return switch (name) {
      case "month" -> MONTH;
      case "apply" -> APPLY;
      case "type" -> ENTRY_TYPE;
      default -> STRING;
    };
  }

  private static Operation get(String path, String name, String description) {
    return write("GET", path, name, description, null);
  }

  private static Operation write(String method, String path, String name, String description, Map<String, Object> body) {
    return new Operation(method, "/api/v1" + path, name, description, body, null);
  }

  private static Operation handoff(String method, String path, String name, String description, String action) {
    return new Operation(method, "/api/v1" + path, name, description, null, action);
  }

  private static Map<String, Object> body(Map<String, Object> fields, String... required) {
    return Map.of("type", "object", "properties", fields, "required", List.of(required), "additionalProperties", false);
  }

  private static Map<String, Object> choices(String... values) {
    return Map.of("type", "string", "enum", List.of(values));
  }

  private static Map<String, Object> nullable(Map<String, Object> property) {
    return Map.of("anyOf", List.of(property, Map.of("type", "null")));
  }

  private static Map<String, Object> plus(Map<String, Object> fields, String name, Object property) {
    var updated = new LinkedHashMap<>(fields);
    updated.put(name, property);
    return Map.copyOf(updated);
  }

  private McpOperations() {}
}
