package com.nummivio.application.backup;

import com.nummivio.application.backup.BackupSnapshot.Budget;
import com.nummivio.application.backup.BackupSnapshot.Category;
import com.nummivio.application.backup.BackupSnapshot.Contribution;
import com.nummivio.application.backup.BackupSnapshot.Goal;
import com.nummivio.application.backup.BackupSnapshot.Plan;
import com.nummivio.application.backup.BackupSnapshot.PlanTerm;
import com.nummivio.application.backup.BackupSnapshot.Rule;
import com.nummivio.application.backup.BackupSnapshot.Tag;
import com.nummivio.application.backup.BackupSnapshot.Transaction;
import com.nummivio.application.backup.BackupSnapshot.TransactionTag;
import com.nummivio.application.backup.BackupSnapshot.Wallet;
import com.nummivio.domain.BudgetIdentity;
import com.nummivio.domain.BudgetScope;
import com.nummivio.domain.BudgetTimeline;
import com.nummivio.domain.CategoryTree;
import com.nummivio.domain.Entry;
import com.nummivio.domain.Recurrence.Frequency;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;

/**
 * One restore owns a fresh ID map for each collection. No ID from the file is used as a database
 * key.
 */
final class BackupRestore {
  private final Map<UUID, UUID> wallets;
  private final Map<UUID, UUID> categories;
  private final Map<UUID, UUID> tags;
  private final Map<UUID, UUID> transactions;
  private final Map<UUID, UUID> goals;
  private final Map<UUID, UUID> plans;
  private final Map<UUID, UUID> terms;
  private final Map<UUID, UUID> contributions;
  private final Map<UUID, UUID> rules;
  private final CategoryTree hierarchy;
  private final Map<UUID, Wallet> originalWallets = new HashMap<>();
  private final Map<LocalDate, Set<Integer>> transactionOrders = new HashMap<>();

  static BackupSnapshot prepare(BackupSnapshot source) {
    if (!Integer.valueOf(1).equals(required(source).version())) throw invalid();
    var snapshot = convertLegacyBudgets(source);
    return new BackupRestore(snapshot).remap(snapshot);
  }

  private static BackupSnapshot convertLegacyBudgets(BackupSnapshot source) {
    List<Plan> plans = new ArrayList<>(required(source.budgetPlans()));
    List<PlanTerm> terms = new ArrayList<>(required(source.budgetPlanTerms()));
    for (Budget budget : required(source.budgets())) {
      var scope = BudgetScope.of(required(budget).categoryId(), budget.categoryIds());
      plans.add(new Plan(budget.id()));
      terms.add(
          new PlanTerm(
              budget.id(),
              budget.id(),
              budget.month(),
              true,
              true,
              budget.limit(),
              budget.name() == null ? "Ngân sách" : budget.name(),
              budget.icon() == null ? "budget" : budget.icon(),
              scope.categoryIds()));
    }
    return new BackupSnapshot(
        source.version(),
        source.wallets(),
        source.categories(),
        source.tags(),
        source.transactions(),
        source.transactionTags(),
        List.of(),
        plans,
        terms,
        source.goals(),
        source.contributions(),
        source.recurring());
  }

  private BackupRestore(BackupSnapshot source) {
    wallets = newIds(source.wallets(), Wallet::id);
    categories = newIds(source.categories(), Category::id);
    tags = newIds(source.tags(), Tag::id);
    transactions = newIds(source.transactions(), Transaction::id);
    goals = newIds(source.goals(), Goal::id);
    plans = newIds(source.budgetPlans(), Plan::id);
    terms = newIds(source.budgetPlanTerms(), PlanTerm::id);
    contributions = newIds(source.contributions(), Contribution::id);
    rules = newIds(source.recurring(), Rule::id);
    source.wallets().forEach(wallet -> originalWallets.put(wallet.id(), wallet));
    hierarchy =
        new CategoryTree(
            source.categories().stream()
                .map(
                    category ->
                        new CategoryTree.Node(
                            category.id(),
                            required(category.type()),
                            category.parentId(),
                            required(category.archived())))
                .toList());
    hierarchy.checkSnapshot();
  }

  private BackupSnapshot remap(BackupSnapshot source) {
    return new BackupSnapshot(
        source.version(),
        source.wallets().stream().map(this::wallet).toList(),
        source.categories().stream().map(this::category).toList(),
        source.tags().stream().map(tag -> new Tag(id(tags, tag.id()), name(tag.name()))).toList(),
        source.transactions().stream().map(this::transaction).toList(),
        required(source.transactionTags()).stream().map(this::transactionTag).toList(),
        List.of(),
        source.budgetPlans().stream().map(plan -> new Plan(id(plans, plan.id()))).toList(),
        planTerms(source),
        source.goals().stream().map(this::goal).toList(),
        source.contributions().stream().map(this::contribution).toList(),
        source.recurring().stream().map(this::rule).toList());
  }

  private Wallet wallet(Wallet wallet) {
    var type = required(wallet.type());
    if (wallet.hasSavings() && !"SAVINGS".equals(type)) throw invalid();
    if (wallet.rateBps() != null && (wallet.rateBps() < 0 || wallet.rateBps() > 2000)
        || wallet.termMonths() != null && (wallet.termMonths() < 1 || wallet.termMonths() > 120)
        || wallet.startDate() != null
            && wallet.maturityDate() != null
            && wallet.maturityDate().isBefore(wallet.startDate()))
      throw invalid();
    return new Wallet(
        id(wallets, wallet.id()),
        name(wallet.name()),
        type,
        signed(wallet.openingBalance()),
        icon(wallet.icon()),
        required(wallet.archived()),
        wallet.bankName(),
        wallet.rateBps(),
        wallet.termMonths(),
        wallet.startDate(),
        wallet.maturityDate());
  }

  private Category category(Category category) {
    return new Category(
        id(categories, category.id()),
        name(category.name()),
        category.type(),
        icon(category.icon()),
        optionalId(categories, category.parentId()),
        category.archived());
  }

  private Transaction transaction(Transaction tx) {
    var original =
        new Entry(
            tx.type(),
            tx.amount(),
            tx.walletId(),
            tx.toWalletId(),
            tx.categoryId(),
            tx.date(),
            tx.note(),
            List.of(),
            null);
    var entry = remapEntry(original);
    var order = tx.sortOrder();
    if (order != null
        && (order <= 0
            || !transactionOrders.computeIfAbsent(entry.date(), date -> new HashSet<>()).add(order)))
      throw invalid();
    return new Transaction(
        id(transactions, tx.id()),
        entry.type(),
        entry.amount(),
        entry.walletId(),
        entry.toWalletId(),
        entry.categoryId(),
        entry.date(),
        entry.note(),
        tx.clientRequestId(),
        required(tx.createdAt()),
        order);
  }

  private TransactionTag transactionTag(TransactionTag link) {
    return new TransactionTag(
        id(transactions, required(link).transactionId()), id(tags, link.tagId()));
  }

  private Entry remapEntry(Entry entry) {
    if (entry.categoryId() != null
        && !required(hierarchy.get(entry.categoryId())).type().equals(entry.type()))
      throw invalid();
    return new Entry(
        entry.type(),
        entry.amount(),
        id(wallets, entry.walletId()),
        optionalId(wallets, entry.toWalletId()),
        optionalId(categories, entry.categoryId()),
        entry.date(),
        entry.note(),
        entry.tagIds().stream().map(tag -> id(tags, tag)).toList(),
        null);
  }

  private List<PlanTerm> planTerms(BackupSnapshot source) {
    Map<UUID, List<BudgetTimeline.Term>> timelines = new HashMap<>();
    List<PlanTerm> result = new ArrayList<>();
    for (PlanTerm term : source.budgetPlanTerms()) {
      var planId = id(plans, term.planId());
      var scope = new BudgetScope(required(term.categoryIds()));
      scope.validate(hierarchy, scope.categoryIds());
      var identity = new BudgetIdentity(required(term.name()), required(term.icon()));
      var definition =
          new BudgetTimeline.Term(
              term.id(),
              required(term.month()),
              required(term.onlyMonth()),
              required(term.active()),
              positive(term.limit()),
              identity,
              scope);
      timelines.computeIfAbsent(term.planId(), ignored -> new ArrayList<>()).add(definition);
      result.add(
          new PlanTerm(
              id(terms, term.id()),
              planId,
              term.month(),
              term.onlyMonth(),
              term.active(),
              term.limit(),
              identity.name(),
              identity.icon(),
              scope.categoryIds().stream().map(category -> id(categories, category)).toList()));
    }
    List<BudgetTimeline.Allocation> allocations = new ArrayList<>();
    for (Plan plan : source.budgetPlans()) {
      allocations.addAll(new BudgetTimeline(required(timelines.get(plan.id()))).allocations());
    }
    BudgetTimeline.validateNoConflicts(allocations);
    return result;
  }

  private Goal goal(Goal goal) {
    return new Goal(
        id(goals, goal.id()),
        name(goal.name()),
        positive(goal.targetAmount()),
        required(goal.targetDate()),
        icon(required(goal.icon())));
  }

  private Contribution contribution(Contribution contribution) {
    return new Contribution(
        id(contributions, contribution.id()),
        id(goals, contribution.goalId()),
        positive(contribution.amount()),
        required(contribution.date()));
  }

  private Rule rule(Rule rule) {
    boolean active = required(rule.active());
    var entry = required(rule.template());
    // Inactive templates can retain historical categories. An active rule must still be postable.
    if (entry.categoryId() != null && !hierarchy.accepts(entry.categoryId(), entry.type(), !active))
      throw invalid();
    if (active
        && (archived(entry.walletId())
            || entry.toWalletId() != null && archived(entry.toWalletId()))) throw invalid();
    return new Rule(
        id(rules, rule.id()),
        remapEntry(entry),
        Frequency.valueOf(required(rule.frequency())).name(),
        required(rule.nextDate()),
        active,
        required(rule.anchorDay()));
  }

  private boolean archived(UUID walletId) {
    return required(required(originalWallets.get(walletId)).archived());
  }

  private static <T> Map<UUID, UUID> newIds(List<T> rows, Function<T, UUID> key) {
    Map<UUID, UUID> ids = new HashMap<>();
    for (T row : required(rows)) {
      var original = required(key.apply(required(row)));
      if (ids.put(original, UUID.randomUUID()) != null) throw invalid();
    }
    return ids;
  }

  private static UUID id(Map<UUID, UUID> ids, UUID original) {
    return required(ids.get(required(original)));
  }

  private static UUID optionalId(Map<UUID, UUID> ids, UUID original) {
    return original == null ? null : id(ids, original);
  }

  private static IllegalArgumentException invalid() {
    return new IllegalArgumentException("Invalid backup");
  }

  private static <T> T required(T value) {
    if (value == null) throw invalid();
    return value;
  }

  private static String name(String value) {
    if (required(value).isBlank() || value.length() > 128) throw invalid();
    return value;
  }

  private static String icon(String value) {
    if (value != null && value.length() > 64) throw invalid();
    return value;
  }

  private static long signed(Long value) {
    if (required(value) < -Entry.MAX || value > Entry.MAX) throw invalid();
    return value;
  }

  private static long positive(Long value) {
    if (signed(value) <= 0) throw invalid();
    return value;
  }
}
