package com.nummivio.domain;

import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/** Budget membership identifies one spending limit, independently of ledger/category history. */
public record BudgetScope(List<UUID> categoryIds) {
  public BudgetScope {
    if (categoryIds == null
        || categoryIds.isEmpty()
        || categoryIds.stream().anyMatch(Objects::isNull)
        || new HashSet<>(categoryIds).size() != categoryIds.size())
      throw new IllegalArgumentException("Select distinct expense categories");
    categoryIds = List.copyOf(categoryIds);
  }

  /** A nonnull legacy alias is valid only if it names the sole selected category. */
  public static BudgetScope of(UUID legacyId, List<UUID> selected) {
    if (selected == null) return new BudgetScope(legacyId == null ? null : List.of(legacyId));
    var scope = new BudgetScope(selected);
    if (legacyId != null && !legacyId.equals(scope.legacyId()))
      throw new IllegalArgumentException("Conflicting budget category fields");
    return scope;
  }

  public UUID legacyId() {
    return categoryIds.size() == 1 ? categoryIds.getFirst() : null;
  }

  /**
   * A new member must be an active expense category. Existing historical membership may be archived
   * or may overlap due to later category regrouping; totals still use a set union.
   * Creation/expansion may not introduce a redundant ancestor and child in the same budget.
   */
  public void validate(CategoryTree tree, Collection<UUID> retainedIds) {
    Set<UUID> selected = new HashSet<>(categoryIds);
    Set<UUID> retained = new HashSet<>(retainedIds);
    for (UUID id : selected) {
      var node = tree.get(id);
      boolean already = retained.contains(id);
      if (node == null || !"EXPENSE".equals(node.type()) || !already && node.archived())
        throw new IllegalArgumentException("Select an active expense category");
      UUID parent = node.parentId();
      Set<UUID> visited = new HashSet<>();
      while (parent != null && visited.add(parent)) {
        if (selected.contains(parent) && !(already && retained.contains(parent)))
          throw new IllegalArgumentException(
              "A category already covered by its parent is redundant");
        var ancestor = tree.get(parent);
        if (ancestor == null || !already && ancestor.archived())
          throw new IllegalArgumentException("Select an active expense category");
        parent = ancestor.parentId();
      }
    }
  }
}
