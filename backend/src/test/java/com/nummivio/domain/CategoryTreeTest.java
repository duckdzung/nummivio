package com.nummivio.domain;

import static org.junit.jupiter.api.Assertions.*;
import com.nummivio.domain.CategoryTree.Node;
import java.util.*;
import org.junit.jupiter.api.Test;

class CategoryTreeTest {
  private final UUID root = UUID.randomUUID(), leaf = UUID.randomUUID();
  private static CategoryTree tree(Node... nodes) { return new CategoryTree(List.of(nodes)); }

  @Test void snapshotValidationIsOrderIndependentAndRejectsAThirdLevelOrCrossType() {
    var parent = new Node(root, "EXPENSE", null, false);
    var child = new Node(leaf, "EXPENSE", root, false);
    assertDoesNotThrow(tree(child, parent)::checkSnapshot);
    assertThrows(IllegalArgumentException.class, tree(new Node(UUID.randomUUID(),"EXPENSE",leaf,false), child,parent)::checkSnapshot);
    assertThrows(IllegalArgumentException.class, tree(new Node(leaf,"INCOME",root,false),parent)::checkSnapshot);
    assertThrows(IllegalArgumentException.class, tree(child)::checkSnapshot);
  }

  @Test void archiveKeepsTheFamilyButDoesNotTurnTheRootIntoALeaf() {
    var archivedChild=new Node(leaf,"EXPENSE",root,true);
    var archivedParent=new Node(root,"EXPENSE",null,true);
    assertDoesNotThrow(tree(archivedChild,archivedParent)::checkSnapshot);
    assertThrows(IllegalArgumentException.class,tree(new Node(leaf,"EXPENSE",root,false),archivedParent)::checkSnapshot);
    var catalog=tree(archivedChild,new Node(root,"EXPENSE",null,false));
    assertFalse(catalog.accepts(root,"EXPENSE",false));
    assertFalse(catalog.accepts(leaf,"EXPENSE",false));
    assertTrue(catalog.accepts(root,"EXPENSE",true));
    assertTrue(catalog.accepts(leaf,"EXPENSE",true));
    assertFalse(catalog.accepts(root,"INCOME",true));
  }
}
