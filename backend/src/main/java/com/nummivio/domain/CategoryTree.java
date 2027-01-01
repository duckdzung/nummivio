package com.nummivio.domain;

import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/**
 * Rules for one owner's category forest. Parentage is explicit; names never imply relationships.
 */
public final class CategoryTree {
  public record Node(UUID id, String type, UUID parentId, boolean archived) {}

  private final Map<UUID, Node> nodes = new HashMap<>();
  private final Set<UUID> groups = new HashSet<>(), groupsWithActiveChildren = new HashSet<>();

  public CategoryTree(Collection<Node> categories) {
    for (Node node : categories) {
      if (node.id() == null
          || !("EXPENSE".equals(node.type()) || "INCOME".equals(node.type()))
          || nodes.put(node.id(), node) != null)
        throw new IllegalArgumentException("Invalid category");
      if (node.parentId() != null) {
        groups.add(node.parentId());
        if (!node.archived()) groupsWithActiveChildren.add(node.parentId());
      }
    }
  }

  public Node get(UUID id) {
    return nodes.get(id);
  }

  private boolean validParent(Node node, boolean allowArchivedParent) {
    Node parent = get(node.parentId());
    return parent != null
        && !parent.id().equals(node.id())
        && parent.parentId() == null
        && parent.type().equals(node.type())
        && (allowArchivedParent || !parent.archived());
  }

  /** Only new or changed links must obey today's rules; metadata edits do not rewrite history. */
  public void checkChange(Node next) {
    Node previous = get(next.id());
    boolean moved = previous == null || !Objects.equals(previous.parentId(), next.parentId());
    boolean activating = previous != null && previous.archived() && !next.archived();
    if ((moved || activating)
        && next.parentId() != null
        && (!validParent(next, false) || groups.contains(next.id())))
      throw new IllegalArgumentException("Select an active root category of the same type");
    if (next.archived()
        && (previous == null || !previous.archived())
        && groupsWithActiveChildren.contains(next.id()))
      throw new IllegalArgumentException("Archive or move the active child categories first");
  }

  /** Archived families may be restored together; live children require an active parent. */
  public void checkSnapshot() {
    for (Node node : nodes.values())
      if (node.parentId() != null
          && (!validParent(node, node.archived()) || groups.contains(node.id())))
        throw new IllegalArgumentException("Invalid category hierarchy");
  }

  public boolean accepts(UUID categoryId, String type, boolean retainHistorical) {
    Node node = get(categoryId);
    if (node == null || !node.type().equals(type)) return false;
    return retainHistorical
        || !node.archived()
            && !groups.contains(node.id())
            && (node.parentId() == null || validParent(node, false));
  }
}
