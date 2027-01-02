package com.nummivio.application.backup;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.nummivio.domain.Entry;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Version 1 exchange format. Only legacy snapshots have a nonempty budgets array. */
public record BackupSnapshot(
    Integer version,
    List<Wallet> wallets,
    List<Category> categories,
    List<Tag> tags,
    List<Transaction> transactions,
    List<TransactionTag> transactionTags,
    List<Budget> budgets,
    List<Plan> budgetPlans,
    List<PlanTerm> budgetPlanTerms,
    List<Goal> goals,
    List<Contribution> contributions,
    List<Rule> recurring) {
  public record Wallet(
      UUID id,
      String name,
      String type,
      Long openingBalance,
      String icon,
      Boolean archived,
      String bankName,
      Integer rateBps,
      Integer termMonths,
      LocalDate startDate,
      LocalDate maturityDate,
      Long principal,
      UUID openRequestId,
      UUID closeRequestId,
      LocalDate closedDate,
      Long actualInterest) {
    public boolean hasSavings() {
      return bankName != null
          || rateBps != null
          || termMonths != null
          || startDate != null
          || maturityDate != null || principal != null || openRequestId != null
          || closeRequestId != null || closedDate != null || actualInterest != null;
    }
  }

  public record Category(
      UUID id, String name, String type, String icon, UUID parentId, Boolean archived) {}

  public record Tag(UUID id, String name) {}

  public record Transaction(
      UUID id,
      String type,
      Long amount,
      UUID walletId,
      UUID toWalletId,
      UUID categoryId,
      LocalDate date,
      String note,
      UUID clientRequestId,
      Instant createdAt,
      @JsonInclude(JsonInclude.Include.NON_NULL) Integer sortOrder,
      @JsonInclude(JsonInclude.Include.NON_NULL) UUID interestFor) {}

  public record TransactionTag(UUID transactionId, UUID tagId) {}

  public record Budget(
      UUID id,
      UUID categoryId,
      List<UUID> categoryIds,
      LocalDate month,
      Long limit,
      String name,
      String icon) {}

  public record Plan(UUID id) {}

  public record PlanTerm(
      UUID id,
      UUID planId,
      LocalDate month,
      Boolean onlyMonth,
      Boolean active,
      Long limit,
      String name,
      String icon,
      List<UUID> categoryIds) {}

  public record Goal(UUID id, String name, Long targetAmount, LocalDate targetDate, String icon) {}

  public record Contribution(UUID id, UUID goalId, Long amount, LocalDate date) {}

  public record Rule(
      UUID id,
      Entry template,
      String frequency,
      LocalDate nextDate,
      Boolean active,
      Integer anchorDay) {}
}
